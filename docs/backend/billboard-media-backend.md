# Backend Technical Document: Billboard Media and Legal Document Uploads

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | [com.theadbasket.backend.owner](../../backend/src/main/java/com/theadbasket/backend/owner) |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Billboard Media and Legal Document Uploads](../functional/billboard-media-and-legal-documents.md) |
| Linked Frontend Technical Doc | [Billboard Media and Legal Document Uploads](../frontend/billboard-media-frontend.md) |
| Related ADRs / PRs | [#39](../prs/PR-39-owner-billboard-media-pipeline.md) · [#48](../prs/PR-48-in-form-cover-photo-selection-media-previews-lightbox.md) · [#65](../prs/PR-65-owner-legal-document-upload-pipeline.md) · [#78](../prs/PR-78-fix-legal-docs-cleanup-reorder-and-media-sync-batching.md) |

## 2. Purpose & Ownership Boundaries

Media belongs to one billboard. The owner API ingests files, applies a manifest of changes, maintains the cover and serves private bytes. Public gallery retrieval uses a separate controller. [Review submission](listing-moderation-backend.md) checks the resulting stored photos. For image processing, streaming, storage adapters and cleanup, see the [media pipeline architecture](../architecture/media-pipeline.md).

## 3. Architecture & Component Interaction

```mermaid
sequenceDiagram
    participant C as Owner API
    participant S as Sync service
    participant O as Object store
    participant T as Transaction service
    C->>S: Manifest and files
    S->>S: Validate mappings and check ownership
    S->>O: Write new objects
    S->>T: Lock listing and reconcile media
    alt Commit succeeds
        T->>O: Remove staged objects after commit
        T-->>S: Ordered media
        S-->>C: Return media array
    else Sync fails
        T-->>S: Propagate failure
        S->>O: Clean up new objects
        S-->>C: Return error
    end
```

## 4. Key Classes & Responsibilities

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| --- | --- | --- | --- |
| [OwnerListingController](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingController.java) | MVC | Bind files, JSON parts and principal | `syncMedia`, `getMediaRaw` |
| [OwnerMediaSyncService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaSyncService.java) | Coordination | Validate batch, skip known uploads, stage objects and clean up on error | `syncMedia`, `getMediaFile` |
| [OwnerMediaTransactionalService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaTransactionalService.java) | JPA transaction | Recheck owner, calculate final counts, update rows and cover | `executeSync`, `setCover`, `reorderMedia`, `deleteSingleMedia` |
| [LocalFileStorageService](../../backend/src/main/java/com/theadbasket/backend/common/storage/LocalFileStorageService.java) | Storage | Inspect file contents, process images and persist through ObjectStore | `storeImage`, `storeVideo`, `storeDocument` |
| [BillboardMediaDto](../../backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardMediaDto.java) | Mapping | Choose a public or protected retrieval path | `from` |

## 5. Configuration, Environment Variables & Constants

| Name / Property | Type | Default | Source | Purpose & Impact |
| --- | --- | --- | --- | --- |
| `spring.servlet.multipart.max-file-size` and `max-request-size` | Data size | 55 MB and 65 MB | [application.yml](../../backend/src/main/resources/application.yml) | Multipart limits before service validation |
| `MAX_BATCH_FILES` and `MAX_BATCH_BYTES` | Count and bytes | 10 and 60 MiB | OwnerMediaSyncService | Per sync request |
| `MAX_VIDEO_BYTES` | Bytes | 52428800 | application.yml | Default video ceiling |
| `UPLOAD_DIR` | String | `./uploads` | application.yml | Default local storage root |
| `MEDIA_BASE_URL` | String | `/api/media` | application.yml | Public DTO URL prefix |

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

All paths below are relative to `/api/owner/listings/{id}/media` and require an OWNER bearer identity. The listing ID must belong to the principal.

| Method and suffix | Request | Success |
| --- | --- | --- |
| GET collection | No body | 200, ordered media array |
| POST collection | Multipart file, category and optional uploadId | 201, one media DTO |
| POST `/sync` | Required JSON part `manifest` and optional repeated `files` | 200, resulting media array |
| PUT `/{mediaId}/cover` | No body | 200, selected day photo DTO |
| PUT `/reorder` | JSON object with `mediaIds` in desired public order | 200, ordered media array |
| DELETE `/{mediaId}` | No body | 204 |
| GET `/{mediaId}/raw` | No body | 200, inline byte stream with content type and length |

Example manifest for one new photo replacing media ID 42. In multipart form the image is the first `files` part. For deletion only, use an empty mappings array.

```json
{
  "stagedDeleteIds": [42],
  "fileMappings": [
    {
      "clientIndex": 0,
      "category": "DAY_PHOTO",
      "uploadId": "443e6f82-22ce-4178-b7c1-ece12ab4411e",
      "isCover": true
    }
  ]
}
```

Each media DTO exposes `id`, `category`, `fileUrl`, `originalName`, `contentType`, `fileSizeBytes`, `isCover`, `displayOrder` and `createdTs`. The upload ID is a request deduplication key.

### 6.2 Internal Service Contracts / Events *(If Applicable)*

Single upload wraps the file in a one-item manifest, generating an ID if absent. Batch sync checks one mapping per file, unique in-range indexes and distinct nonblank upload IDs. [SyncFileMapping](../../backend/src/main/java/com/theadbasket/backend/owner/dto/SyncFileMapping.java) accepts indexes 0–9 and up to 64 hexadecimal or hyphen characters for the ID.

## 7. Data Model & Persistence

[V9](../../backend/src/main/resources/db/migration/V9__create_billboard_media.sql) creates `billboard_media`. Unique indexes cover `(billboard_id, upload_id)` and `(billboard_id, is_cover)`. Non-covers use null. [StoragePaths](../../backend/src/main/java/com/theadbasket/backend/owner/StoragePaths.java) separates `billboards/{id}` from `documents/{id}`. Database rows reference storage keys. See the [migration ledger](../architecture/database-migrations.md) for the schema history. Owner reads sort by display order then creation time.

## 8. State & Lifecycle Management

- Before ingest, skip existing upload IDs for this listing. The separate transactional service locks the listing, checks ownership and suspension again and rechecks upload IDs. It applies staged removals and new additions to the projected counts before mutating rows.
- The first flagged incoming day photo wins. Clear the previous cover before inserting its replacement. Without a cover, the first new day photo can become cover. If still missing, promote the lowest ordered remaining day photo.
- Actual additions or removals move ACTIVE to PENDING_APPROVAL. Cover-only and order-only writes preserve status. Active and pending inventories must retain at least two daylight photos.
- On failure the outer service attempts removal of newly written keys. Staged old objects are removed after commit. Each batch commits separately. A subsequent failure cannot roll back prior batches.

## 9. Security, Authorization & Validation

[MediaCategory](../../backend/src/main/java/com/theadbasket/backend/owner/MediaCategory.java) limits day, night, surrounding, video, ownership and approval counts to 10, 5, 5, 1, 1 and 1 respectively. Image inputs are JPEG or PNG up to 10 MiB, subject to the pipeline’s image dimension limits. Video accepts MP4 or QuickTime. Documents accept PDF, JPEG or PNG up to 20 MiB.

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) denies public document and private prefixes. [MediaController](../../backend/src/main/java/com/theadbasket/backend/common/storage/MediaController.java) independently rejects those keys. Private DTO URLs point to the owner raw route. It checks owner, listing and media association before opening storage. Responses set private no-store caching, nosniff and a sandboxed content policy.

## 10. Error Handling & Observability

| HTTP | Conditions |
| --- | --- |
| 400 | Invalid manifest, unsupported content, category cap, service size check, invalid cover or suspended listing |
| 401 / 403 | Missing authentication or wrong role on owner routes |
| 404 | Missing or foreign listing, unknown media or missing raw object |
| 409 | Removal or sync would leave an active or pending listing below two day photos |
| 413 | Multipart request rejected for size before normal processing |

The service logs skipped upload IDs and cleanup counts. Distinguish `FILE_TOO_LARGE` from a transient network failure. Avoid including document bytes in diagnostics.

## 11. Dependencies

Spring MVC multipart binding, JPA, Apache Tika, image decoding and the object store. [OrphanedMediaCleanupJob](../../backend/src/main/java/com/theadbasket/backend/owner/OrphanedMediaCleanupJob.java) checks stale listing directories. This job runs independently of transaction cleanup.

## 12. Known Limitations, Trade-offs & Technical Debt

Replay protection is scoped to a listing and upload ID. Reusing a filename with a new ID does not deduplicate it. Reorder expects all public IDs once, excluding documents. It checks length and membership without a separate duplicate-ID check. The owner raw route also supports owned gallery records.

## 13. Local Testing & Verification

Run from `backend/` with Java 25 and the integration test configuration.

```sh
mvn -Dtest=OwnerMediaSyncIntegrationTest,OrphanedMediaCleanupJobTest test
```

[Media integration tests](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerMediaSyncIntegrationTest.java) cover legal serving, replay at the cap, concurrent sync, cover replacement, ordering, re-review and deletion. [Cleanup tests](../../backend/src/test/java/com/theadbasket/backend/owner/OrphanedMediaCleanupJobTest.java) cover dry run, stale directories and deletion thresholds. Full suite execution is pending.
