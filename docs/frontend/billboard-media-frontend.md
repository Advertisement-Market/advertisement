# Frontend Technical Document: Billboard Media and Legal Document Uploads

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | [NewBillboardListing](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx) · Gallery and registration documents |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Billboard Media and Legal Document Uploads](../functional/billboard-media-and-legal-documents.md) |
| Linked Backend Technical Doc | [Billboard Media and Legal Document Uploads](../backend/billboard-media-backend.md) |
| Related ADRs / PRs | [#39](../prs/PR-39-owner-billboard-media-pipeline.md) · [#48](../prs/PR-48-in-form-cover-photo-selection-media-previews-lightbox.md) · [#65](../prs/PR-65-owner-legal-document-upload-pipeline.md) · [#78](../prs/PR-78-fix-legal-docs-cleanup-reorder-and-media-sync-batching.md) |

## 2. Purpose & Ownership Boundaries

Two callers share the file picker and upload planner. Registration can send six categories after obtaining an initial listing ID. The standalone editor handles four gallery categories. Both perform media requests after the listing has been saved.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page Component | Auth / Role Guard | Description |
| --- | --- | --- | --- |
| `/owners/register` | [OwnerRegister](../../frontend/src/pages/OwnerRegister/OwnerRegister.jsx) | Registration or member onboarding | Gallery in step 5, documents in step 6, filenames in step 7 |
| `/owners/listings/new` | NewBillboardListing | OWNER | Gallery in step 3 after details and pricing |
| `/owners/listings/:id/edit` | NewBillboardListing | OWNER | Existing files, staged changes and cover selection |

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["Registration steps 5 and 6"] --> C["UploadZone"]
    B["ListingStep3"] --> C
    C --> D["Normalise each selected file"]
    D --> E["Plan additions and removals"]
    E --> F["Execute pending batches"]
    F --> G{"Every batch saved?"}
    G -->|Yes| H["Finish cover or review actions"]
    G -->|No| I["Retain completed IDs for retry"]
    I --> F
```

## 4. Key Components, Hooks & Utilities

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| --- | --- | --- | --- |
| [Registration steps](../../frontend/src/pages/OwnerRegister/steps.jsx) | Views | Select legal files and show review summary | `f_ownershipDocs`, `f_approvalDocs` |
| [UploadZone and normalizeUploadItem](../../frontend/src/pages/OwnerRegister/widgets.jsx) | Shared controls | File checks, local IDs, previews, cover and undo | `category`, `maxCount`, `files`, `existingFiles` |
| [ListingStep3](../../frontend/src/pages/NewBillboardListing/steps.jsx) | Editor | Combine stored and new gallery entries and display remaining count | `f_stagedDeleteIds`, `f_selectedCover` |
| [mediaSyncBatcher.js](../../frontend/src/features/owner/mediaSyncBatcher.js) | Planner and executor | Pack files, distribute removals, skip completed work | `planMediaSyncBatches`, `executeMediaSyncBatches` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `MAX_SYNC_BATCH_FILES` | Number | 10 | Batcher | Items per request |
| `MAX_SYNC_BATCH_BYTES` | Number | 50 MiB | Batcher | Target file bytes before multipart overhead |
| `MIN_ACTIVE_DAY_PHOTOS` / `MAX_DAY_PHOTOS` | Numbers | 2 / 10 | Batcher | Multi-batch replacement planning |
| `MAX_VIDEO_BYTES` | Number | 50 MiB | [config.js](../../frontend/src/lib/config.js) | MP4 or MOV |
| Gallery image / legal file | Size | 10 / 20 MiB | UploadZone | JPEG or PNG, also PDF for legal files |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

`normalizeUploadItem` converts a File or wrapped item to an object with `id` and `file`. The caller adds `category`. New covers refer to a local upload ID. Existing covers refer to a persisted media ID. Removing a new item drops it from local state. Removing a stored file adds its ID to the pending deletion list until undo or save.

### 6.2 API Endpoints Consumed

| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| --- | --- | --- | --- |
| `POST /api/auth/register/owner` or `POST /api/onboarding/owner` | registerOwner or onboardOwner | Obtain first listing ID | Read `initialListingId` from the successful response |
| `POST /api/owner/listings/{id}/media/sync` | [ownerListingApi.syncMedia](../../frontend/src/features/owner/ownerListingApi.js) | One batch | JSON Blob named manifest and repeated files fields, returns media array |
| `PUT /api/owner/listings/{id}/media/{mediaId}/cover` | setCover | Changed existing cover after sync | No body, returns one media object |
| `POST /api/owner/listings/{id}/submit` | submitListing | Separate review request when appropriate | See [submission rules](listing-moderation-frontend.md) |

The editor reads gallery data from the [listing DTO mapping](../../frontend/src/features/auth/registrationMappers.js). The upload and reorder wrappers also exist in the client. The reviewed wizard uses batch sync for file additions and removals.

## 7. State Management, Data Flow & Form Validation

1. Registration collects day, night, surrounding, video, ownership and approval files. It retains `lastMediaPayloadRef` for retry. A missing initial ID leads to My Listings guidance. No batches means no upload or automatic registration submission.
2. The editor maps four categories from stored media. Count surviving day photos after staged removals and additions. The create path asks the batcher to pick the first day photo when no explicit cover exists.
3. When an owner replaces photos across batches, the planner pairs daylight deletions with additions so active and pending listings retain two daylight photos. See the [media pipeline](../architecture/media-pipeline.md) for batch limits and server processing.
4. Each request reindexes pending files from zero. A successful batch records completed upload and delete IDs. The next attempt skips them. New cover intent travels in `fileMappings`. Existing cover changes use a separate PUT.

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI Behavior |
| --- | --- | --- |
| Empty or invalid file | Zero bytes, unsupported type or excessive size | Reject locally with feedback |
| Pending live changes | Active listing has additions or removals | Warn about another review |
| Partial failure | Earlier batches succeeded | Report progress where available. Registration offers retry for recoverable errors. |
| Oversize rejection | HTTP 413 or file size error | Batcher classifies the failure as non-retryable. Registration suppresses simple retry. |
| Submit failure | Registration files saved but submission failed | Direct owner to My Listings rather than uploading again |

## 9. Security, Accessibility & Performance

Preview controls use temporary object URLs for local files and release them on cleanup. Existing media uses returned URLs. Keep document categories out of gallery UI. File accept filters assist selection. The server validates content and access. The picker provides filename feedback, preview, cover and undo controls.

## 10. Dependencies

React register context, [registration draft storage](../../frontend/src/pages/OwnerRegister/ownerDraftStorage.js), shared API client, FormData, File and Blob. [Listing save order](billboard-listing-frontend.md) determines which state already exists when an upload fails.

## 11. Known Limitations, Trade-offs & Technical Debt

Completed-ID sets live in refs and are lost on reload. A saved text draft cannot restore the selected file bytes. First-step success does not cover subsequent batches. The Legal Data form has no matching step in the current standalone listing editor.

## 12. Local Testing & Verification

From `frontend/` run the targeted suites.

```sh
npm test -- src/features/owner/mediaSyncBatcher.test.js src/pages/OwnerRegister/widgets.test.jsx src/pages/OwnerRegister/OwnerRegister.test.jsx src/pages/OwnerRegister/OwnerRegister.scenarios.test.jsx src/pages/NewBillboardListing/NewBillboardListing.test.jsx
```

[Batcher tests](../../frontend/src/features/owner/mediaSyncBatcher.test.js) cover boundaries, replacement order, retry IDs and 413. [Widget tests](../../frontend/src/pages/OwnerRegister/widgets.test.jsx) check cover selection and undo. [Registration tests](../../frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx) cover partial failure and filenames. [Scenario tests](../../frontend/src/pages/OwnerRegister/OwnerRegister.scenarios.test.jsx) cover invalid files. [Editor tests](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.test.jsx) exercise partial edits and cover failure with mocked requests. Full suite execution is pending.
