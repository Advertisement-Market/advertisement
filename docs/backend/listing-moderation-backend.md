# Backend Technical Document: Listing Submission, Verification and Moderation

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | [com.theadbasket.backend.owner](../../backend/src/main/java/com/theadbasket/backend/owner) |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Listing Submission, Verification and Moderation](../functional/listing-submission-and-moderation.md) |
| Linked Frontend Technical Doc | [Listing Submission, Verification and Moderation](../frontend/listing-moderation-frontend.md) |
| Related ADRs / PRs | [#39](../prs/PR-39-owner-billboard-media-pipeline.md) · [#56](../prs/PR-56-listing-submit-auth-error-propagation.md) · [#123](../prs/PR-123-persistent-listing-alerts-and-form-ux-fixes.md) · [#128](../prs/PR-128-listing-status-stepper.md) |

## 2. Purpose & Ownership Boundaries

The service decides when an owner can submit inventory, when an admin can change its status and what must be checked again after a change. Creation, file updates and review requests can commit independently. A stored status is the reliable record of the last successful transition.

## 3. Architecture & Component Interaction

```mermaid
flowchart TD
    A["Owner submits listing ID"] --> B{"Owned listing found?"}
    B -->|No| C["Return 404"]
    B -->|Yes| D{"Current status"}
    D -->|Pending or active| E["Return current DTO"]
    D -->|Suspended| F["Reject transition"]
    D -->|Draft or rejected| G{"Two stored day photos?"}
    G -->|No| H["Return photo requirement"]
    G -->|Yes| I["Ensure cover and clear rejection reason"]
    I --> J{"Moderation required?"}
    J -->|Yes| K["Save pending approval"]
    J -->|No| L["Save active"]
```

## 4. Key Classes & Responsibilities

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| --- | --- | --- | --- |
| [OwnerListingController](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingController.java) | Owner API | Bind listing ID and authenticated user | `submitListing` |
| [AdminListingController](../../backend/src/main/java/com/theadbasket/backend/owner/AdminListingController.java) | Admin API | Restrict decisions to ADMIN and validate request bodies | Approve, reject, suspend, unsuspend and feature |
| [OwnerListingService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingService.java) | Service | Enforce transitions, count photos and emit notifications | `submitListing`, `approveListing`, `rejectListing`, `suspendListing`, `unsuspendListing` |
| [BillboardListing](../../backend/src/main/java/com/theadbasket/backend/owner/BillboardListing.java) | Entity | Clear featured on non-active status | `setStatus` |
| [OwnerMediaTransactionalService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaTransactionalService.java) | Media writes | Return active inventory to review on actual additions or deletions | `executeSync`, `deleteSingleMedia` |

## 5. Configuration, Environment Variables & Constants

| Name / Property | Type | Default | Source | Purpose & Impact |
| --- | --- | --- | --- | --- |
| `app.listings.moderation-required` | Boolean | true | `LISTINGS_MODERATION_REQUIRED` in [application.yml](../../backend/src/main/resources/application.yml) | Owner submission saves PENDING_APPROVAL when true, ACTIVE otherwise |
| `DAY_PHOTO.getMinCount()` | Integer | 2 | [MediaCategory](../../backend/src/main/java/com/theadbasket/backend/owner/MediaCategory.java) | Rechecked on approval |
| `app.dev-review.enabled` | Boolean | false | [application-dev.yml](../../backend/src/main/resources/application-dev.yml) | Separate development controller also requires the dev profile |

The moderation flag controls the owner submission branch. The active media-change transaction sets PENDING_APPROVAL directly.

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

Use bearer authentication. Owner calls take the current user's ID from the principal. Admin paths below are relative to `/api/admin/listings/{id}`. Every successful row returns HTTP 200 and a [BillboardListingDto](../../backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingDto.java).

| Method and path | Role and input | Allowed source and effect |
| --- | --- | --- |
| `POST /api/owner/listings/{id}/submit` | OWNER, no body | Own DRAFT or REJECTED with enough photos becomes pending or active. PENDING_APPROVAL and ACTIVE return unchanged. |
| `POST /approve` | ADMIN, no body | PENDING_APPROVAL with two day photos becomes ACTIVE. Clear rejection reason. |
| `POST /reject` | ADMIN, reason | PENDING_APPROVAL becomes REJECTED. Store trimmed reason. |
| `POST /suspend` | ADMIN, reason | ACTIVE or PENDING_APPROVAL becomes SUSPENDED. Store trimmed reason. |
| `POST /unsuspend` | ADMIN, no body | SUSPENDED becomes DRAFT. Clear suspension reason. |
| `PATCH /featured` | ADMIN, required featured boolean | True requires ACTIVE. False clears placement. Lifecycle stays unchanged. |

Example [AdminReviewRequest](../../backend/src/main/java/com/theadbasket/backend/owner/dto/AdminReviewRequest.java) for rejection. The same body shape is used to suspend.

```json
{"reason": "Please upload a clearer daylight photo of the billboard frame."}
```

Example response excerpt immediately after rejection. Other listing fields are omitted.

```json
{
  "status": "REJECTED",
  "rejectionReason": "Please upload a clearer daylight photo of the billboard frame.",
  "featured": false
}
```

### 6.2 Internal Service Contracts / Events *(If Applicable)*

On a new submission, count persisted DAY_PHOTO records. If no cover exists, promote the first day photo by display order. Clear the previous rejection reason, save and call `NotificationService.createNotification`. Approval, rejection and suspension also create owner notifications targeting `/owners/dashboard?tab=listings`. The restore and feature methods return the saved DTO without that call.

## 7. Data Model & Persistence

[V9](../../backend/src/main/resources/db/migration/V9__create_billboard_media.sql) adds `status`, `rejection_reason` and `suspension_reason` to `billboard_listings`, with a status index. It backfills legacy rows as ACTIVE and defaults new rows to DRAFT. The category index on `billboard_media` supports the count. [V16](../../backend/src/main/resources/db/migration/V16__billboard_showcase_featured.sql) adds showcase placement. The service reads repository state without a separate moderation cache.

## 8. State & Lifecycle Management

Each decision runs in a transaction. Repeated submission of a pending or active listing returns before photo counting or notification. A repeat admin approval fails because the source is no longer pending. The decision methods load by ID without the explicit row lock used for [metadata edits](billboard-listing-backend.md).

Two correction paths exist. The API accepts a rejected listing directly for resubmission. The wizard normally PATCHes first, changing REJECTED to DRAFT and clearing the reason. A later failure can leave that draft saved. [Media changes](billboard-media-backend.md) on an active listing requeue it independently of owner submit.

## 9. Security, Authorization & Validation

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) separates OWNER and ADMIN namespaces. The admin controller additionally declares an ADMIN role check. The owner service returns the same 404 for an absent record and one owned by somebody else. Reject and suspend require a nonblank reason of at most 500 characters. [AdminFeaturedRequest](../../backend/src/main/java/com/theadbasket/backend/owner/dto/AdminFeaturedRequest.java) requires a non-null flag.

## 10. Error Handling & Observability

| HTTP | Code or condition | Diagnosis |
| --- | --- | --- |
| 400 | `INVALID_STATUS_TRANSITION` | Compare requested action with stored status |
| 400 | `MINIMUM_DAY_PHOTOS_REQUIRED` | Count stored DAY_PHOTO records on this listing |
| 400 | `VALIDATION_FAILED` | Check decision reason or featured field |
| 401 / 403 | Authentication or role mismatch | Check the API namespace and authenticated role |
| 404 | `BILLBOARD_NOT_FOUND` | Check listing ID and ownership for submit |

Service logs include IDs, status changes and, for rejection and suspension, the reason text. Keep decision notes limited to necessary review feedback. A photo minimum conflict during media removal is a separate HTTP 409.

## 11. Dependencies

Spring Security, MVC validation, JPA repositories and notification creation. [DevReviewController](../../backend/src/main/java/com/theadbasket/backend/dev/DevReviewController.java) exposes a development-only GET collection and PATCH under `/api/dev/review/billboards`. It applies its own checks and operates directly on repositories. See the [dev review console guide](../architecture/dev-review-console.md) for local setup. Use the admin endpoints above to verify production behaviour.

## 12. Known Limitations, Trade-offs & Technical Debt

Submission checks photo count and lifecycle. The reviewed method does not verify legal documents or enforce a review deadline. Notification wording can still refer to review when submission activates immediately. A suspended record blocks owner metadata and media writes and submission. The separate listing delete method enforces ownership and inventory count without a suspension check.

## 13. Local Testing & Verification

From `backend/` with Java 25 and the integration test configuration, run the following.

```sh
mvn -Dtest=OwnerMediaSyncIntegrationTest,DevReviewControllerTest test
```

[OwnerMediaSyncIntegrationTest.java](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerMediaSyncIntegrationTest.java) follows upload, submit, reject, resubmit, approve, requeue, suspend and restore. Separate methods check metadata-only edits, cover and order changes. [DevReviewControllerTest.java](../../backend/src/test/java/com/theadbasket/backend/dev/DevReviewControllerTest.java) covers the development switch, required reasons and activation checks. The development tests are separate from admin API coverage. Full suite execution is pending.
