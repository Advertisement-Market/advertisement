import { describe, it, expect, vi } from 'vitest';
import {
  MAX_SYNC_BATCH_BYTES,
  MAX_SYNC_BATCH_FILES,
  MediaSyncPlanError,
  packMediaChunks,
  planMediaSyncBatches,
  executeMediaSyncBatches,
} from './mediaSyncBatcher';

const makeItem = (id, category = 'DAY_PHOTO', size = 1024) => ({
  id,
  category,
  file: { name: `${id}.jpg`, size },
});

describe('mediaSyncBatcher', () => {
  describe('packMediaChunks', () => {
    it('returns empty array for 0 items', () => {
      expect(packMediaChunks([])).toEqual([]);
    });

    it('keeps exact 10 files and exact 50MB in a single chunk', () => {
      const tenItems = Array.from({ length: MAX_SYNC_BATCH_FILES }, (_, i) =>
        makeItem(`f-${i}`, 'DAY_PHOTO', 1024),
      );
      expect(packMediaChunks(tenItems)).toHaveLength(1);

      const exact50Mb = [
        makeItem('a', 'DAY_PHOTO', 25 * 1024 * 1024),
        makeItem('b', 'DAY_PHOTO', 25 * 1024 * 1024),
      ];
      expect(packMediaChunks(exact50Mb)).toHaveLength(1);
    });

    it('splits at 11 files and at 50MB + 1 byte while preserving order', () => {
      const elevenItems = Array.from({ length: 11 }, (_, i) => makeItem(`f-${i}`));
      const fileChunks = packMediaChunks(elevenItems);
      expect(fileChunks).toHaveLength(2);
      expect(fileChunks[0].map((x) => x.id)).toEqual(elevenItems.slice(0, 10).map((x) => x.id));
      expect(fileChunks[1].map((x) => x.id)).toEqual(['f-10']);

      const over50Mb = [
        makeItem('a', 'DAY_PHOTO', 25 * 1024 * 1024),
        makeItem('b', 'DAY_PHOTO', 25 * 1024 * 1024 + 1),
      ];
      const byteChunks = packMediaChunks(over50Mb);
      expect(byteChunks).toHaveLength(2);
      expect(byteChunks[0].map((x) => x.id)).toEqual(['a']);
      expect(byteChunks[1].map((x) => x.id)).toEqual(['b']);
    });

    it('places a single oversized file (>50MB) in its own 1-item chunk', () => {
      const items = [
        makeItem('small-1', 'DAY_PHOTO', 1024),
        makeItem('huge-video', 'VIDEO', MAX_SYNC_BATCH_BYTES + 5 * 1024 * 1024),
        makeItem('small-2', 'OWNERSHIP_DOC', 1024),
      ];
      const chunks = packMediaChunks(items);
      expect(chunks).toHaveLength(3);
      expect(chunks[1].map((x) => x.id)).toEqual(['huge-video']);
    });
  });

  describe('planMediaSyncBatches (simulation-based delete placement)', () => {
    it('returns empty array when both items and deletes are empty', () => {
      expect(planMediaSyncBatches({ items: [], stagedDeleteIds: [] })).toEqual([]);
    });

    it('returns 1 delete-only batch when items are empty and deletes are present', () => {
      expect(planMediaSyncBatches({ items: [], stagedDeleteIds: [10, 11] })).toEqual([
        { items: [], stagedDeleteIds: [10, 11] },
      ]);
    });

    it('places all 3 DAY_PHOTO deletes in chunk 0 when existing=10 and replacing 3 on ACTIVE listing', () => {
      const existingMedia = Array.from({ length: 10 }, (_, i) => ({
        id: 100 + i,
        category: 'DAY_PHOTO',
      }));
      const items = [
        makeItem('n1', 'DAY_PHOTO', 20 * 1024 * 1024),
        makeItem('n2', 'DAY_PHOTO', 20 * 1024 * 1024),
        makeItem('n3', 'DAY_PHOTO', 20 * 1024 * 1024),
      ];

      const batches = planMediaSyncBatches({
        items,
        stagedDeleteIds: [100, 101, 102],
        existingMedia,
        listingStatus: 'ACTIVE',
      });

      expect(batches).toHaveLength(2);
      expect(batches[0].stagedDeleteIds).toEqual([100, 101, 102]);
      expect(batches[1].stagedDeleteIds).toEqual([]);
    });

    it('splits DAY_PHOTO deletes across chunks when existing=2 and replacing 2 across 2 chunks on ACTIVE listing', () => {
      const existingMedia = [
        { id: 1, category: 'DAY_PHOTO' },
        { id: 2, category: 'DAY_PHOTO' },
      ];
      const items = [
        makeItem('n1', 'DAY_PHOTO', 30 * 1024 * 1024),
        makeItem('n2', 'DAY_PHOTO', 30 * 1024 * 1024),
      ];

      const batches = planMediaSyncBatches({
        items,
        stagedDeleteIds: [1, 2],
        existingMedia,
        listingStatus: 'ACTIVE',
      });

      expect(batches).toHaveLength(2);
      expect(batches[0].stagedDeleteIds).toEqual([1]);
      expect(batches[1].stagedDeleteIds).toEqual([2]);
    });

    it('handles existing=10 and replacing all 10 on ACTIVE listing', () => {
      const existingMedia = Array.from({ length: 10 }, (_, i) => ({
        id: 10 + i,
        category: 'DAY_PHOTO',
      }));
      const items = Array.from({ length: 10 }, (_, i) =>
        makeItem(`n-${i}`, 'DAY_PHOTO', 10 * 1024 * 1024),
      );

      const batches = planMediaSyncBatches({
        items,
        stagedDeleteIds: existingMedia.map((m) => m.id),
        existingMedia,
        listingStatus: 'ACTIVE',
      });

      expect(batches.length).toBeGreaterThan(1);
      expect(batches[0].stagedDeleteIds).toHaveLength(10);
    });

    it('allows deleting all DAY_PHOTOs in chunk 0 on DRAFT listing where min-2 is off', () => {
      const existingMedia = [
        { id: 1, category: 'DAY_PHOTO' },
        { id: 2, category: 'DAY_PHOTO' },
      ];
      const items = [
        makeItem('night-1', 'NIGHT_PHOTO', 30 * 1024 * 1024),
        makeItem('night-2', 'NIGHT_PHOTO', 30 * 1024 * 1024),
      ];

      const batches = planMediaSyncBatches({
        items,
        stagedDeleteIds: [1, 2],
        existingMedia,
        listingStatus: 'DRAFT',
      });

      expect(batches).toHaveLength(2);
      expect(batches[0].stagedDeleteIds).toEqual([1, 2]);
    });

    it('fails fast with MediaSyncPlanError when no ordering satisfies min-2 on ACTIVE listing', () => {
      const existingMedia = [
        { id: 1, category: 'DAY_PHOTO' },
        { id: 2, category: 'DAY_PHOTO' },
      ];
      const items = [
        makeItem('night-1', 'NIGHT_PHOTO', 30 * 1024 * 1024),
        makeItem('night-2', 'NIGHT_PHOTO', 30 * 1024 * 1024),
      ];

      expect(() =>
        planMediaSyncBatches({
          items,
          stagedDeleteIds: [1, 2],
          existingMedia,
          listingStatus: 'ACTIVE',
        }),
      ).toThrow(MediaSyncPlanError);
    });
  });

  describe('executeMediaSyncBatches', () => {
    it('re-indexes clientIndex from 0 per batch, tracks progress, and skips completed items on retry', async () => {
      const items = [
        makeItem('u1', 'DAY_PHOTO', 30 * 1024 * 1024),
        makeItem('u2', 'DAY_PHOTO', 30 * 1024 * 1024),
      ];
      const batches = planMediaSyncBatches({ items, stagedDeleteIds: [99] });

      const completedUploadIds = new Set();
      const completedDeleteIds = new Set();
      const progressEvents = [];

      const syncMediaFn = vi
        .fn()
        .mockResolvedValueOnce([{ id: 1, isCover: true }])
        .mockRejectedValueOnce(new Error('Network glitch'))
        .mockResolvedValueOnce([{ id: 2 }]);

      await expect(
        executeMediaSyncBatches({
          listingId: 50,
          batches,
          syncMediaFn,
          completedUploadIds,
          completedDeleteIds,
          onProgress: (p) => progressEvents.push(p),
        }),
      ).rejects.toMatchObject({
        partialUpload: {
          uploadedFiles: 1,
          totalFiles: 2,
          completedBatches: 1,
          totalBatches: 2,
          isPartialEdit: true,
        },
      });

      expect(syncMediaFn).toHaveBeenCalledTimes(2);
      expect(syncMediaFn.mock.calls[0][1].fileMappings[0].clientIndex).toBe(0);
      expect(syncMediaFn.mock.calls[1][1].fileMappings[0].clientIndex).toBe(0);

      // Retry with same completed sets -> skips chunk 1 and sends only u2 with same uploadId
      await executeMediaSyncBatches({
        listingId: 50,
        batches,
        syncMediaFn,
        completedUploadIds,
        completedDeleteIds,
        onProgress: (p) => progressEvents.push(p),
      });

      expect(syncMediaFn).toHaveBeenCalledTimes(3);
      expect(syncMediaFn.mock.calls[2][1]).toEqual({
        stagedDeleteIds: [],
        fileMappings: [{ clientIndex: 0, category: 'DAY_PHOTO', uploadId: 'u2', isCover: false }],
      });
    });

    it('marks HTTP 413 / FILE_TOO_LARGE errors as non-retryable', async () => {
      const items = [makeItem('huge', 'VIDEO', 55 * 1024 * 1024)];
      const batches = planMediaSyncBatches({ items });
      const err413 = Object.assign(new Error('Request Entity Too Large'), {
        response: { status: 413 },
      });
      const syncMediaFn = vi.fn().mockRejectedValueOnce(err413);

      await expect(
        executeMediaSyncBatches({
          listingId: 50,
          batches,
          syncMediaFn,
        }),
      ).rejects.toMatchObject({
        isNonRetryable: true,
      });
    });

    it('preserves firstDayAssigned across retries when assignFirstDayCover is true and Batch 0 already succeeded', async () => {
      const items = [
        makeItem('d1', 'DAY_PHOTO', 30 * 1024 * 1024),
        makeItem('d2', 'DAY_PHOTO', 30 * 1024 * 1024),
      ];
      const batches = planMediaSyncBatches({ items });
      const completedUploadIds = new Set();

      const syncMediaFn = vi
        .fn()
        .mockResolvedValueOnce([{ id: 1, isCover: true }])
        .mockRejectedValueOnce(new Error('Batch 1 failed'))
        .mockResolvedValueOnce([{ id: 2, isCover: false }]);

      await expect(
        executeMediaSyncBatches({
          listingId: 50,
          batches,
          syncMediaFn,
          assignFirstDayCover: true,
          completedUploadIds,
        }),
      ).rejects.toThrow('Batch 1 failed');

      expect(syncMediaFn.mock.calls[0][1].fileMappings[0].isCover).toBe(true);

      await executeMediaSyncBatches({
        listingId: 50,
        batches,
        syncMediaFn,
        assignFirstDayCover: true,
        completedUploadIds,
      });

      expect(syncMediaFn).toHaveBeenCalledTimes(3);
      expect(syncMediaFn.mock.calls[2][1].fileMappings[0]).toEqual({
        clientIndex: 0,
        category: 'DAY_PHOTO',
        uploadId: 'd2',
        isCover: false,
      });
    });
  });
});
