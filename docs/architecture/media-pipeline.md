# Media Pipeline & Object Storage Architecture

> **Living Document** — Canonical architecture reference for media upload, validation, processing, storage, serving, batching, and cleanup in **The AdBasket**.
>
> **Last Updated:** 2026-12-21 (reflects [PR #141](../prs/PR-141-refactor-common-storage-object-store.md))

---

## 1. Version History & Evolution

The media pipeline evolved across five major PRs. Historical snapshots are preserved in each linked PR document:

| Version | Date | PR | Summary of Changes |
| :--- | :--- | :--- | :--- |
| **v1 — Initial Media Pipeline** | 2026-10-23 | [PR #39](../prs/PR-39-owner-billboard-media-pipeline.md) | Introduced `billboard_media` (`V9__create_billboard_media.sql`), `MediaCategory` (`DAY_PHOTO`, `NIGHT_PHOTO`, `SURROUNDING_PHOTO`, `VIDEO`), `FileStorageService` / `LocalFileStorageService` (Tika MIME detection, 25 MP / 10,000 px check, EXIF rotation, 2560 px resize, JPEG 0.85, `Semaphore(2)`, MP4 validation), `OwnerMediaSyncService`, `OwnerMediaTransactionalService`, `WebMvcConfig` static `/api/media/**`, and listing moderation lifecycle (`DRAFT` / `PENDING_APPROVAL` / `ACTIVE` / `REJECTED` / `SUSPENDED`). |
| **v2 — Cover Selection, Previews & Lightbox** | 2026-11-09 | [PR #48](../prs/PR-48-in-form-cover-photo-selection-media-previews-lightbox.md) | Added in-form cover photo selection (`⭐ COVER` + deterministic auto-promotion on delete), `ImageLightboxModal` (root portal, keyboard nav, focus trap), `fileUrl` / `storageKey` normalization in edit mode, and post-registration `syncMedia(initialListingId, ...)` in `OwnerRegister`. |
| **v3 — Private Legal Documents** | 2026-11-22 | [PR #65](../prs/PR-65-owner-legal-document-upload-pipeline.md) | Extended `MediaCategory` with `isPublic` flag and added private `OWNERSHIP_DOC` / `APPROVAL_DOC` (`maxCount = 1`, PDF/JPG/PNG up to 20 MB verbatim via `storeDocument`). Stored under `documents/{listingId}/`, denied on `/api/media/documents/**` in `SecurityConfig`, and served exclusively via authenticated `GET /api/owner/listings/{id}/media/{mediaId}/raw`. |
| **v4 — Cleanup, Reorder Fix & Chunked Batching** | 2026-12-02 | [PR #78](../prs/PR-78-fix-legal-docs-cleanup-reorder-and-media-sync-batching.md) | Added `StoragePaths.java`, `OrphanedMediaCleanupJob` (grace period, dry-run default, circuit breaker, 500-ID DB batching), `MediaCategory.isPublicCategory`, `reorderMedia()` filtering for public gallery assets, `documents/{id}` deletion on listing delete, `mediaSyncBatcher.js` (10 files / 50 MB client chunks with `DAY_PHOTO` min-2/max-10 simulation & idempotent retries), Step 7 legal doc filename summary, and `nginx.conf` `proxy_read_timeout 120s`. |
| **v5 — `ObjectStore` Port & ArchUnit Boundary** | 2026-12-21 | [PR #141](../prs/PR-141-refactor-common-storage-object-store.md) | Introduced storage-agnostic `ObjectStore` port (`put`, `get`, `delete`, `deletePrefix`, `list`) and `LocalObjectStore` (`common.storage.local`). Removed `FileStorageService.resolvePath(String)`. Replaced `WebMvcConfig` disk handler with streaming `MediaController`. Migrated `OrphanedMediaCleanupJob`, `OwnerMediaTransactionalService`, `OwnerMediaSyncService`, and `OwnerListingController` off `java.nio.file.*`. Streamed videos/documents directly without 50 MB heap buffering. Preserved `UPLOAD_DIR` compatibility. Added `archunit-junit5:1.4.2` + `StorageArchitectureTest`. |

---

## 2. Current Architecture (v5)

```mermaid
flowchart LR
    subgraph Frontend ["Frontend (React SPA)"]
        UI["OwnerRegister / NewBillboardListing / AdvertiserRegister"]
        UZ["UploadZone + ThumbnailCard + ImageLightboxModal"]
        MSB["mediaSyncBatcher.js (<=10 files, <=50 MB/chunk)"]
    end

    subgraph Proxy ["Reverse Proxy"]
        NGX["nginx (client_max_body_size 65M, proxy_read_timeout 120s)"]
    end

    subgraph Web ["Backend Web Layer"]
        SEC["SecurityConfig (deny /api/media/documents/**)"]
        MC["MediaController (/api/media/** public)"]
        OLC["OwnerListingController (/sync, /raw, /cover, /reorder)"]
    end

    subgraph Services ["Domain & Maintenance"]
        OMS["OwnerMediaSyncService (two-phase I/O)"]
        OMT["OwnerMediaTransactionalService (DB + afterCommit)"]
        OMJ["OrphanedMediaCleanupJob (dryRun default)"]
    end

    subgraph Storage ["common.storage (no java.nio.file.*)"]
        FSS["FileStorageService"]
        LFSS["LocalFileStorageService"]
        OS["ObjectStore Port"]
    end

    subgraph Local ["common.storage.local (ONLY java.nio.file.*)"]
        LOS["LocalObjectStore"]
    end

    UI --> UZ --> MSB --> NGX
    NGX --> SEC
    SEC --> MC --> OS
    SEC --> OLC --> OMS
    OMS --> FSS
    OMS --> OMT
    OMT --> FSS
    OMJ --> FSS
    OMJ --> OS
    LFSS -.implements.-> FSS
    LFSS --> OS
    LOS -.implements.-> OS
```

### Architectural Boundary (Enforced by ArchUnit)
- [StorageArchitectureTest.java](../../backend/src/test/java/com/theadbasket/backend/arch/StorageArchitectureTest.java) uses `com.tngtech.archunit:archunit-junit5:1.4.2` (Java 25 bytecode support) to forbid any `java.nio.file.*` dependency inside:
  - `com.theadbasket.backend.owner..`
  - `com.theadbasket.backend.advertiser..`
  - `com.theadbasket.backend.config..`
  - `com.theadbasket.backend.common.storage..` *(excluding `com.theadbasket.backend.common.storage.local..`)*

---

## 3. Storage Contracts

### `ObjectStore` ([ObjectStore.java](../../backend/src/main/java/com/theadbasket/backend/common/storage/ObjectStore.java))
```java
record StoredObject(InputStream stream, String contentType, long contentLength) {}
record StoredObjectSummary(String key, Instant lastModified) {}

long put(String key, InputStream inputStream, long contentLength, String contentType);
Optional<StoredObject> get(String key);
void delete(String key);
void deletePrefix(String prefix);
List<StoredObjectSummary> list(String prefix);
```

### `LocalObjectStore` ([LocalObjectStore.java](../../backend/src/main/java/com/theadbasket/backend/common/storage/local/LocalObjectStore.java))
- Encapsulates all `java.nio.file.*` operations behind `resolveSafe(key)` (rejects blank keys, leading `/`, null bytes, and `..` directory traversal).
- Rejects symlinks on writes, reads, and `list(prefix)` via `LinkOption.NOFOLLOW_LINKS` / `Files.isSymbolicLink`.
- `list(prefix)` returns regular file summaries plus empty top-level child directories (so empty orphaned directories are still swept by `OrphanedMediaCleanupJob`).
- Binds `app.storage.local.root-dir` with backward-compatible fallback to `${app.storage.upload-dir:./uploads}`.

### `FileStorageService` ([FileStorageService.java](../../backend/src/main/java/com/theadbasket/backend/common/storage/FileStorageService.java))
- High-level API: `storeImage`, `storeVideo`, `storeDocument`, `delete`, `deleteQuietly`, `deleteDirectory`, `open`.
- Contains **no `java.nio.file.Path` methods** (`resolvePath` was removed in PR #141).

---

## 4. Asset Validation, Processing & Streaming

| Asset Type | Max Size | Allowed MIME (Content-Byte Verified via Apache Tika) | Processing | Buffering Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **Images** (`DAY_PHOTO`, `NIGHT_PHOTO`, `SURROUNDING_PHOTO`) | `10 MB` | `image/jpeg`, `image/png` | Pre-decode check (`<= 25 MP`, `<= 10,000 px`), subsampling, EXIF rotation, downscale max edge to `2560 px`, JPEG quality `0.85`, `Semaphore(2)` concurrency throttle. | Buffered into `byte[]` (post-resize) before `objectStore.put(...)`. |
| **Videos** (`VIDEO`) | `50 MB` (`app.storage.max-video-bytes`) | `video/mp4`, `video/quicktime` (ISO/QuickTime `ftyp` check) | Stored verbatim as `.mp4` or `.mov`. | Streamed directly from `MultipartFile.getInputStream()` to `objectStore.put(...)`. |
| **Documents** (`OWNERSHIP_DOC`, `APPROVAL_DOC`) | `20 MB` | `application/pdf`, `image/jpeg`, `image/png` | Stored verbatim (no resize/re-encode/EXIF). | Streamed directly from `MultipartFile.getInputStream()` to `objectStore.put(...)`. |

---

## 5. Serving Paths & Security Headers

| Path | Visibility | Handler | Headers |
| :--- | :--- | :--- | :--- |
| `GET /api/media/**` *(excluding `documents/`)* | Public | [MediaController.java](../../backend/src/main/java/com/theadbasket/backend/common/storage/MediaController.java) | `Cache-Control: public, max-age=86400`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Content-Length` |
| `/api/media/documents/**` | **Denied** | `SecurityConfig` `.denyAll()` + defensive `404` in `MediaController` | Never served publicly |
| `GET /api/owner/listings/{id}/media/{mediaId}/raw` | Authenticated Owner | [OwnerListingController.java](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingController.java) | `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Content-Disposition: inline; filename="..."`, `Content-Length` |

---

## 6. Two-Phase Sync, Batching & Idempotency

### Size Limits Across Layers
| Layer | Limit | Location |
| :--- | :--- | :--- |
| **Client batcher** | `10` files / `50 MB` | `frontend/src/features/owner/mediaSyncBatcher.js` |
| **Backend sync service** | `10` files / `60 MB` | `OwnerMediaSyncService.java` |
| **Spring multipart** | `65 MB` | `backend/src/main/resources/application.yml` |
| **Reverse proxy** | `65M` body / `120s` read timeout | `frontend/nginx.conf` |

### Sync Execution Flow
1. **Client chunking (`planMediaSyncBatches` / `executeMediaSyncBatches`)**:
   - Greedily packs items into sequential chunks while preserving order.
   - Simulates `DAY_PHOTO` min-2 (`ACTIVE` / `PENDING_APPROVAL`) and max-10 bounds across every intermediate chunk when placing `stagedDeleteIds`.
   - Tracks `completedUploadIds` and `completedDeleteIds` so transient retries skip already-committed work without duplicating files or re-creating listings.
   - Classifies `413` / `FILE_TOO_LARGE` / `MaxUploadSizeExceeded` as non-retryable.
2. **Server Phase 1 (`OwnerMediaSyncService`)**:
   - Validates batch size, checks existing `uploadId`s (idempotency), writes new files via `FileStorageService`, and records `List<String>` storage keys.
   - On any exception, deletes all newly written keys via `fileStorageService.deleteQuietly(key)`.
3. **Server Phase 2 (`OwnerMediaTransactionalService`)**:
   - Commits DB inserts/deletes atomically under lock, enforces per-category caps and single cover photo uniqueness (`uq_billboard_media_cover`), and re-queues `ACTIVE` listings to `PENDING_APPROVAL` when media changes.
   - Registers `TransactionSynchronization.afterCommit()` to call `fileStorageService.deleteQuietly(key)` for deleted assets (never deletes on rollback).

---

## 7. Orphaned Media Cleanup Job

[OrphanedMediaCleanupJob.java](../../backend/src/main/java/com/theadbasket/backend/owner/OrphanedMediaCleanupJob.java) periodically sweeps `documents/` and `billboards/` using `objectStore.list(rootDirName)` (zero `java.nio.file.*` imports):
- **Safety defaults:** `dryRun = true` (`app.media.orphan-cleanup-dry-run`), `gracePeriod = 5 min`, `maxDeleteCount = 100`, `maxDeletePercent = 25%`.
- **Canonical ID check:** Requires positive `Long` directory segments (`String.valueOf(id).equals(segment)`).
- **DB batching:** Queries `billboard_listings` in batches of `500` IDs.
- **Circuit breaker:** Aborts the sweep if orphan count exceeds `maxDeleteCount` or `maxDeletePercent` (denominator excludes grace-skipped entries).

---

## 8. Configuration Reference

| Property / Env Var | Default | Purpose |
| :--- | :--- | :--- |
| `app.storage.upload-dir` / `UPLOAD_DIR` | `./uploads` | Legacy upload root directory (kept for backward compatibility) |
| `app.storage.local.root-dir` | `${app.storage.upload-dir:./uploads}` | Root directory bound by `LocalObjectStore` |
| `app.storage.max-video-bytes` / `MAX_VIDEO_BYTES` | `52428800` (50 MB) | Max accepted video upload size |
| `app.media.base-url` / `MEDIA_BASE_URL` | `/api/media` | Public media URL prefix in DTOs |
| `app.media.orphan-cleanup-enabled` | `true` | Enables `OrphanedMediaCleanupJob` |
| `app.media.orphan-cleanup-dry-run` | `true` | Logs orphans without deleting |
| `app.media.orphan-cleanup-grace-period-minutes` | `5` | Minimum age before an unreferenced directory is eligible |
| `app.media.orphan-cleanup-max-delete-count` | `100` | Circuit breaker absolute count threshold |
| `app.media.orphan-cleanup-max-delete-percent` | `25` | Circuit breaker percentage threshold |

---

## 9. Extending the Pipeline

### Adding Advertiser / Agency Media Handling
1. Create a role-specific media table (e.g., `V13__create_advertiser_media.sql`) with unique `(owner_scope, upload_id)`.
2. Store private docs under `documents/` (already denied publicly by `SecurityConfig` and `MediaController`) and stream via an authenticated `/raw` endpoint.
3. Reuse `FileStorageService` and `ObjectStore` directly (no `java.nio.file.*` — enforced automatically by `StorageArchitectureTest`).
4. Reuse `packMediaChunks` / `executeMediaSyncBatches` by extracting shared helpers from `frontend/src/features/owner/mediaSyncBatcher.js` to `frontend/src/lib/mediaSyncBatcher.js`.
5. Extend `OrphanedMediaCleanupJob` (or add a sibling job) to check the new repository before deleting unreferenced prefixes.

### Swapping in Cloud Object Storage (e.g. `S3ObjectStore`)
1. Implement `ObjectStore` in a new package (e.g., `common.storage.s3.S3ObjectStore`) gated by `@ConditionalOnProperty(name = "app.storage.provider", havingValue = "s3")`.
2. Gate `LocalObjectStore` on `havingValue = "local", matchIfMissing = true`.
3. Zero changes are required in `LocalFileStorageService`, `MediaController`, `OwnerMediaSyncService`, `OwnerMediaTransactionalService`, `OwnerListingController`, or `OrphanedMediaCleanupJob`.

---

## 10. Related Documents
- [PR #39 — Owner Billboard Media Pipeline & Inventory Lifecycle](../prs/PR-39-owner-billboard-media-pipeline.md)
- [PR #48 — In-Form Cover Photo Selection, Media Previews & Lightbox Modal](../prs/PR-48-in-form-cover-photo-selection-media-previews-lightbox.md)
- [PR #65 — Legal & Approval Document Upload Pipeline](../prs/PR-65-owner-legal-document-upload-pipeline.md)
- [PR #78 — Legal Doc Deletion Cleanup, Reorder Fix & Chunked Media Sync](../prs/PR-78-fix-legal-docs-cleanup-reorder-and-media-sync-batching.md)
- [PR #141 — `common.storage` / `ObjectStore` Refactor & ArchUnit Boundary](../prs/PR-141-refactor-common-storage-object-store.md)
