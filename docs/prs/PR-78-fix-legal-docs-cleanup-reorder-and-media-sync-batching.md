# Full-Stack Technical Document: Legal Document Deletion Cleanup, Public Media Reordering, Chunked Media Sync, & Step 7 Review Summary

- **PR Link / Ticket:** [PR #78](https://github.com/Advertisement-Market/advertisement/pull/78) (related issue: [#64](https://github.com/Advertisement-Market/advertisement/issues/64#issuecomment-7287857200))
- **Author:** @vedant
- **Date:** 2026-12-02
- **Module / Route:** `backend/src/main/java/com/theadbasket/backend/owner`, `frontend/src/features/owner`, `frontend/src/pages/OwnerRegister`, `frontend/src/pages/NewBillboardListing`, `frontend/nginx.conf`

---

## 1. Overview & Problem Statement

- **Problem Statement:** Four interrelated bugs affected private legal documents (`OWNERSHIP_DOC`, `APPROVAL_DOC`) and large media uploads:
  1. **Orphaned `documents/{id}` on listing deletion:** `OwnerListingService.deleteListing()` only deleted `billboards/{id}`, leaving `documents/{id}` on disk after DB records were removed.
  2. **`reorderMedia()` HTTP 400 with legal documents:** `OwnerMediaTransactionalService.reorderMedia()` compared the incoming gallery `mediaIds` against all `billboard_media` rows (including non-public `OWNERSHIP_DOC` / `APPROVAL_DOC` rows), failing with `VALIDATION_FAILED`.
  3. **Single-batch `syncMedia` exceeding 60 MB ceiling:** `OwnerRegister.jsx` and `NewBillboardListing.jsx` bundled all photos, video, and legal documents into one `syncMedia` request, exceeding `OwnerMediaSyncService.MAX_BATCH_BYTES` (`60 MB`) and `MAX_BATCH_FILES` (`10`) on valid multi-asset payloads.
  4. **Missing legal document filenames in Step 7 Review:** `ReviewStep` (`Step7`) in `OwnerRegister/steps.jsx` omitted `f_ownershipDocs` and `f_approvalDocs` filenames from the `Legal Data` summary card.
- **Key Objectives:**
  - Clean up both `billboards/{id}` and `documents/{id}` on listing deletion via shared storage prefix constants and independent `try/catch` blocks.
  - Extract a single source of truth for public media categories (`MediaCategory.isPublicCategory`) and filter `reorderMedia()` to public assets.
  - Introduce a shared client-side batching/retry utility (`mediaSyncBatcher.js`) with simulation-based `stagedDeleteIds` placement and idempotent retry tracking across `OwnerRegister.jsx` and `NewBillboardListing.jsx`.
  - Display uploaded or server-persisted legal document filenames in Step 7's `Legal Data` review card.

---

## 2. Architecture & Changed Files

### Backend (`com.theadbasket.backend.owner`)
- **New Constants Class:**
  - `backend/src/main/java/com/theadbasket/backend/owner/StoragePaths.java`: Defines `BILLBOARDS_ROOT = "billboards"`, `DOCUMENTS_ROOT = "documents"`, `BILLBOARDS_PREFIX`, `DOCUMENTS_PREFIX`, `billboardsDir(Long listingId)`, and `documentsDir(Long listingId)`.
  - `backend/src/main/java/com/theadbasket/backend/owner/OrphanedMediaCleanupJob.java`: Scheduled orphan sweep (`initialDelay` 60s, `fixedDelay` 1h, `@ConditionalOnProperty` `app.media.orphan-cleanup-enabled`) that scans `documents/` and `billboards/` for canonical positive `Long` directories (`LinkOption.NOFOLLOW_LINKS`, symlinks skipped) whose newest content `lastModifiedTime` is older than a configurable 5-minute grace period and whose `id` is absent from `billboard_listings` (batched in chunks of 500 via `BillboardListingRepository.findExistingIds`). Includes `app.media.orphan-cleanup-dry-run=true` default and a circuit breaker (`maxDeleteCount=100`, `maxDeletePercent=25%`) for safe rollout.
- **Modified Services & DTOs:**
  - `backend/src/main/java/com/theadbasket/backend/owner/MediaCategory.java`: Added `MediaCategory.isPublicCategory(MediaCategory category)` (`category == null || category.isPublic()`).
  - `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardMediaDto.java`: Replaced inline public check with `MediaCategory.isPublicCategory(category)`.
  - `backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaTransactionalService.java`: Filtered `allMedia` in `reorderMedia()` using `MediaCategory.isPublicCategory(m.getCategory())` before building `existingIds` and `mediaMap` for the 1:1 payload check.
  - `backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaSyncService.java`: Replaced hardcoded `"billboards/"` and `"documents/"` prefixes with `StoragePaths.billboardsDir(listingId)` and `StoragePaths.documentsDir(listingId)`.
  - `backend/src/main/java/com/theadbasket/backend/owner/OwnerListingService.java`: Added `deleteListingDirectories(Long listingId)` and `deleteDirectoryQuietly(...)` to delete both `StoragePaths.billboardsDir(listingId)` and `StoragePaths.documentsDir(listingId)` in independent `try/catch` blocks (invoked from both `TransactionSynchronization.afterCommit()` and the synchronous fallback).

### Frontend & Reverse Proxy
- **New Batcher Module & Tests:**
  - `frontend/src/features/owner/mediaSyncBatcher.js`: Shared batching utility (`MAX_SYNC_BATCH_FILES = 10`, `MAX_SYNC_BATCH_BYTES = 50 * 1024 * 1024`) with:
    - `packMediaChunks`: Greedy sequential packing preserving item order; oversized single files (`> 50 MB`) are placed alone in a 1-item chunk so the server validates and returns a clear error.
    - `planMediaSyncBatches`: Simulates `DAY_PHOTO` min-2 (`ACTIVE` / `PENDING_APPROVAL`) and max-10 bounds across every intermediate chunk, placing non-day deletes in chunk 0 and placing/splitting `DAY_PHOTO` deletes across the earliest feasible chunks (or throwing `MediaSyncPlanError` fast if no feasible ordering exists).
    - `executeMediaSyncBatches`: Sequential execution with `0`-based `clientIndex` per batch, `completedUploadIds` / `completedDeleteIds` tracking for idempotent retries, `onProgress` reporting, and non-retryable classification (`413` / `FILE_TOO_LARGE` / `MaxUploadSizeExceeded`).
  - `frontend/src/features/owner/mediaSyncBatcher.test.js`: 14 unit tests covering chunk boundaries, oversized single files, delete-placement simulations (`existing=10` replacing 3, `existing=2` replacing 2, `existing=10` replacing 10, `DRAFT` listing, infeasible `ACTIVE` plan), retry skipping, `assignFirstDayCover` preservation across retries, and non-retryable `413` handling.
- **Modified Pages & Proxy Config:**
  - `frontend/src/pages/OwnerRegister/OwnerRegister.jsx`: Adopted `planMediaSyncBatches` + `executeMediaSyncBatches`, preserved `createdListingIdRef`, `completedUploadIdsRef`, and `completedDeleteIdsRef` across retries so `onboardOwner`/`registerOwner` is never re-called on media retry, added `isSubmittingRef` double-submit guard, and surfaced `"Retry Remaining Uploads"` for retryable partial failures (omitted for non-retryable `413` errors).
  - `frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx`: Adopted `planMediaSyncBatches` + `executeMediaSyncBatches` for both create and edit flows, passing `existingMedia` and `listingStatus` for delete-placement simulation, and surfacing `"Some changes were saved (X of Y files uploaded)..."` when a multi-batch edit fails mid-sequence.
  - `frontend/src/pages/OwnerRegister/widgets.jsx`: Added `getUploadItemFilename(item)` delegating to `normalizeUploadItem(item)` to support `File`, `{ id, file }`, `{ file, name }`, and server-persisted metadata (`originalName` / `name`).
  - `frontend/src/pages/OwnerRegister/steps.jsx`: Updated Step 7's `Legal Data` `ReviewSection` to display `Ownership doc: ...` and `Approval doc: ...` (falling back to `None uploaded`) with `overflowWrap: 'anywhere'`.
  - `frontend/nginx.conf`: Added `proxy_read_timeout 120s;` inside `location /api/` alongside `client_max_body_size 65M;`.

---

## 3. Sequence & Batching Flow

```mermaid
flowchart TD
    A["allNewFiles + stagedDeleteIds"] --> B{"Single chunk <= 10 files & <= 50 MB?"}
    B -- Yes --> C["Single atomic syncMedia request"]
    B -- No --> D["packMediaChunks (greedy sequential)"]
    D --> E["planMediaSyncBatches (simulate 2 <= DAY_PHOTO <= 10)"]
    E -- Infeasible --> F["Throw MediaSyncPlanError (fail fast)"]
    E -- Feasible --> G["executeMediaSyncBatches sequentially"]
    G --> H{"Chunk fails?"}
    H -- Yes, retryable --> I["Track completed uploadIds/deleteIds & offer Retry"]
    H -- Yes, 413 / FILE_TOO_LARGE --> J["Surface non-retryable error (no retry)"]
    H -- All succeed --> K["submitListing (if eligible)"]
```

---

## 4. Verification & Testing Evidence

- **Frontend Full CI (`Prettier`, `ESLint`, `Vite`, `Vitest`):**
  - `npm --prefix frontend run format:check` ➔ **Passed** (`All matched files use Prettier code style!`).
  - `npm --prefix frontend run lint` ➔ **Passed** (`0` errors, `0` warnings).
  - `npm --prefix frontend run build` ➔ **Passed** (`vite build`, 206 modules, 736ms).
  - `npx vitest run` (full frontend suite) ➔ **23 / 23 files passed (368 / 368 tests passed)**, including `mediaSyncBatcher.test.js` (`14/14`), `OwnerRegister.test.jsx` (`42/42`), and `NewBillboardListing.test.jsx` (`45/45`).
- **Backend Compilation & Tests (`Maven`):**
  - `mvn -f backend/pom.xml test "-Dtest=OrphanedMediaCleanupJobTest,OwnerListingServiceTest,OwnerMediaSyncIntegrationTest"` ➔ **44 passed, 1 skipped** (`45` run, `0` failures, `0` errors):
    - `OrphanedMediaCleanupJobTest`: **6 / 7 passed, 1 skipped** (`sweepOrphanedDirectories_skipsSymlinks` skipped on Windows without elevated symlink privilege; covers stale orphans, exact 5m grace boundary, `007`/overflow rejection, `dryRun`, circuit breaker abort, breaker denominator excluding grace-skipped dirs, failure isolation, and 501-ID DB batching).
    - `OwnerListingServiceTest`: **21 / 21 passed** (verifies `billboards/{id}` and `documents/{id}` cleanup on commit and synchronous fallback, neither touched on rollback, and `documents/{id}` still cleaned when `billboards/{id}` throws).
    - `OwnerMediaSyncIntegrationTest`: **18 / 18 passed** (includes `orphanSweep_deletesOrphanedDirectoriesAndPreservesLiveListing`, `reorderWithLegalDocsAndDeleteListing_cleansBothDirectories`, `syncMedia_replayAtCapBoundary_succeedsWithNoDuplicates`, and `syncMedia_replayWithStagedDeleteIds_succeedsWithNoSideEffects` on an `ACTIVE` listing).
