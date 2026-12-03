/**
 * Client-side batching and retry helper for `/api/owner/listings/{id}/media/sync`.
 *
 * Limits are aligned with:
 * - Backend `OwnerMediaSyncService.java`: MAX_BATCH_FILES = 10, MAX_BATCH_BYTES = 60 MB
 * - Spring `application.yml`: spring.servlet.multipart.max-request-size = 65MB
 * - Reverse proxy `frontend/nginx.conf`: client_max_body_size 65M
 *
 * We cap client batches at 50 MB to leave headroom for multipart headers and boundary overhead.
 */
export const MAX_SYNC_BATCH_FILES = 10;
export const MAX_SYNC_BATCH_BYTES = 50 * 1024 * 1024;
export const MAX_DAY_PHOTOS = 10;
export const MIN_ACTIVE_DAY_PHOTOS = 2;

export class MediaSyncPlanError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MediaSyncPlanError';
    this.isNonRetryable = true;
  }
}

/**
 * Greedily packs normalized upload items into sequential chunks without reordering.
 * If a single file exceeds `maxBytes`, it is placed alone in a 1-item chunk so the
 * server can validate and return a clear error rather than looping or dropping it.
 */
export function packMediaChunks(
  items = [],
  { maxFiles = MAX_SYNC_BATCH_FILES, maxBytes = MAX_SYNC_BATCH_BYTES } = {},
) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const chunks = [];
  let currentChunk = [];
  let currentBytes = 0;

  for (const item of items) {
    const fileSize = item?.file?.size ?? item?.size ?? 0;
    const wouldExceedFiles = currentChunk.length >= maxFiles;
    const wouldExceedBytes = currentChunk.length > 0 && currentBytes + fileSize > maxBytes;

    if (wouldExceedFiles || wouldExceedBytes) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }

    currentChunk.push(item);
    currentBytes += fileSize;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
}

/**
 * Plans sequential syncMedia batches while simulating DAY_PHOTO min-2 and max-10 constraints
 * across every intermediate request for ACTIVE and PENDING_APPROVAL listings.
 */
export function planMediaSyncBatches({
  items = [],
  stagedDeleteIds = [],
  existingMedia = [],
  listingStatus = 'DRAFT',
  maxFiles = MAX_SYNC_BATCH_FILES,
  maxBytes = MAX_SYNC_BATCH_BYTES,
} = {}) {
  const cleanDeletes = Array.isArray(stagedDeleteIds) ? [...stagedDeleteIds] : [];
  const cleanItems = Array.isArray(items) ? [...items] : [];

  if (cleanItems.length === 0 && cleanDeletes.length === 0) {
    return [];
  }

  if (cleanItems.length === 0) {
    return [{ items: [], stagedDeleteIds: cleanDeletes }];
  }

  const chunks = packMediaChunks(cleanItems, { maxFiles, maxBytes });
  if (chunks.length === 1) {
    return [{ items: chunks[0], stagedDeleteIds: cleanDeletes }];
  }

  const mediaById = new Map();
  let existingDayCount = 0;
  for (const m of existingMedia || []) {
    if (m && m.id != null) {
      mediaById.set(m.id, m);
    }
    if (m?.category === 'DAY_PHOTO') {
      existingDayCount++;
    }
  }

  const dayPhotoDeleteIds = [];
  const otherDeleteIds = [];
  for (const deleteId of cleanDeletes) {
    const existing = mediaById.get(deleteId);
    if (existing?.category === 'DAY_PHOTO') {
      dayPhotoDeleteIds.push(deleteId);
    } else {
      otherDeleteIds.push(deleteId);
    }
  }

  const requiresMinDayPhotos = listingStatus === 'ACTIVE' || listingStatus === 'PENDING_APPROVAL';

  const remainingDayDeletes = [...dayPhotoDeleteIds];
  let currentDayCount = existingDayCount;
  const planned = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunkItems = chunks[i];
    const chunkDayAdditions = chunkItems.filter((it) => it.category === 'DAY_PHOTO').length;

    const minDeletesNeeded = Math.max(0, currentDayCount + chunkDayAdditions - MAX_DAY_PHOTOS);
    const maxDeletesAllowed = requiresMinDayPhotos
      ? Math.max(0, currentDayCount + chunkDayAdditions - MIN_ACTIVE_DAY_PHOTOS)
      : remainingDayDeletes.length;

    if (minDeletesNeeded > maxDeletesAllowed || minDeletesNeeded > remainingDayDeletes.length) {
      throw new MediaSyncPlanError(
        'Unable to schedule photo replacements within listing limits. Please reduce the number of changes and try again.',
      );
    }

    const deletesToTake = Math.min(remainingDayDeletes.length, maxDeletesAllowed);
    const chunkDayDeletes = remainingDayDeletes.splice(0, deletesToTake);
    currentDayCount = currentDayCount - chunkDayDeletes.length + chunkDayAdditions;

    const chunkDeletes = i === 0 ? [...otherDeleteIds, ...chunkDayDeletes] : chunkDayDeletes;
    planned.push({
      items: chunkItems,
      stagedDeleteIds: chunkDeletes,
    });
  }

  if (remainingDayDeletes.length > 0) {
    throw new MediaSyncPlanError(
      'Unable to schedule photo replacements within listing limits. Please reduce the number of changes and try again.',
    );
  }

  return planned;
}

/**
 * Classifies whether a media sync error is non-retryable (e.g. HTTP 413 / oversized file).
 */
export function isNonRetryableMediaError(err) {
  if (!err) return false;
  if (err.isNonRetryable) return true;
  const status = err?.response?.status;
  const errorCode = err?.response?.data?.errorCode;
  const message = String(err?.response?.data?.message || err?.message || '');
  return (
    status === 413 ||
    errorCode === 'FILE_TOO_LARGE' ||
    /MaxUploadSizeExceeded|Maximum upload size exceeded|exceeds.*limit/i.test(message)
  );
}

/**
 * Formats a user-facing error message for a failed media sync request.
 */
export function formatMediaSyncErrorMessage(err) {
  if (
    err?.response?.status === 413 ||
    /MaxUploadSizeExceeded|Maximum upload size/i.test(err?.message || '')
  ) {
    return 'One of your files exceeds the server upload size limit and cannot be uploaded.';
  }
  return err?.response?.data?.message || err?.message || 'Media upload failed.';
}

/**
 * Executes planned media sync batches sequentially, skipping any uploadIds or stagedDeleteIds
 * already recorded as completed so retries never re-upload finished chunks.
 */
export async function executeMediaSyncBatches({
  listingId,
  batches = [],
  syncMediaFn,
  selectedCover = null,
  assignFirstDayCover = false,
  completedUploadIds = new Set(),
  completedDeleteIds = new Set(),
  onProgress,
}) {
  const totalFiles = batches.reduce((sum, b) => sum + (b.items?.length || 0), 0);
  const totalBatches = batches.length;
  let completedBatches = 0;
  let lastResult = [];

  const hasExplicitDayCover = batches.some((b) =>
    (b.items || []).some(
      (item) =>
        item.category === 'DAY_PHOTO' &&
        selectedCover?.type === 'NEW' &&
        selectedCover.uploadId === item.id,
    ),
  );

  let firstDayAssigned =
    !hasExplicitDayCover &&
    assignFirstDayCover &&
    batches.some((b) =>
      (b.items || []).some(
        (item) => item.category === 'DAY_PHOTO' && completedUploadIds.has(item.id),
      ),
    );

  for (let i = 0; i < totalBatches; i++) {
    const batch = batches[i];
    const pendingItems = (batch.items || []).filter((item) => !completedUploadIds.has(item.id));
    const pendingDeletes = (batch.stagedDeleteIds || []).filter(
      (id) => !completedDeleteIds.has(id),
    );

    if (pendingItems.length === 0 && pendingDeletes.length === 0) {
      completedBatches++;
      continue;
    }

    const fileMappings = pendingItems.map((item, idx) => {
      let isCover = false;
      if (item.category === 'DAY_PHOTO') {
        if (hasExplicitDayCover) {
          isCover = selectedCover?.type === 'NEW' && selectedCover.uploadId === item.id;
        } else if (assignFirstDayCover && !firstDayAssigned) {
          isCover = true;
          firstDayAssigned = true;
        }
      }
      return {
        clientIndex: idx,
        category: item.category,
        uploadId: item.id,
        isCover,
      };
    });

    const filesToSend = pendingItems.map((item) => item.file);
    const manifest = {
      stagedDeleteIds: pendingDeletes,
      fileMappings,
    };

    try {
      lastResult = await syncMediaFn(listingId, manifest, filesToSend);
      for (const item of pendingItems) {
        completedUploadIds.add(item.id);
      }
      for (const id of pendingDeletes) {
        completedDeleteIds.add(id);
      }
      completedBatches++;
      if (onProgress) {
        onProgress({
          completedBatches,
          totalBatches,
          uploadedFiles: completedUploadIds.size,
          totalFiles,
        });
      }
    } catch (err) {
      const nonRetryable = isNonRetryableMediaError(err);
      const error = new Error(formatMediaSyncErrorMessage(err), { cause: err });
      error.response = err?.response;
      error.isNonRetryable = nonRetryable;
      error.partialUpload = {
        uploadedFiles: completedUploadIds.size,
        totalFiles,
        completedBatches,
        totalBatches,
        isPartialEdit: totalBatches > 1 && completedBatches > 0,
      };
      throw error;
    }
  }

  return lastResult;
}
