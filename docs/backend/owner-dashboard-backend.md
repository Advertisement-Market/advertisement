# Backend Technical Document: Owner Dashboard Overview and My Listings

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | [com.theadbasket.backend.owner](../../backend/src/main/java/com/theadbasket/backend/owner) |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Owner Dashboard Overview and My Listings](../functional/owner-dashboard-and-my-listings.md) |
| Linked Frontend Technical Doc | [Owner Dashboard Overview and My Listings](../frontend/owner-dashboard-frontend.md) |
| Related ADRs / PRs | [#68](../prs/PR-68-populate-owner-overview-my-listings.md) · [#127](../prs/PR-127-owner-onboarding-real-state.md) · [#128](../prs/PR-128-listing-status-stepper.md) · [#123](../prs/PR-123-persistent-listing-alerts-and-form-ux-fixes.md) |

## 2. Purpose & Ownership Boundaries

The owner API returns the authenticated owner's entire inventory, computes setup progress and accepts listing actions. The React page chooses the newest three, labels cards and filters locally. Public discovery and administrative moderation have separate entry points.

## 3. Architecture & Component Interaction

```mermaid
sequenceDiagram
    participant UI as Dashboard
    participant C as Owner controllers
    participant S as Owner services
    participant R as Repositories
    par Load inventory
        UI->>C: GET listings
        C->>S: getOwnerListings with principal ID
        S->>R: Find owned rows newest first
        R-->>S: Listings and related data
        S-->>C: Listing DTOs
        C-->>UI: Inventory array
    and Load Overview checklist
        UI->>C: GET onboarding
        C->>S: getStatus with principal ID
        S->>R: Check profile, inventory, photos and blocks
        R-->>S: Stored evidence
        S-->>C: Flags and counts
        C-->>UI: Setup progress
    end
```

## 4. Key Classes & Responsibilities

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| --- | --- | --- | --- |
| [OwnerListingController](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingController.java) | Web | Bind principal and listing ID | List, submit, delete |
| [OwnerListingService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingService.java) | Service | Map inventory and enforce transitions | `getOwnerListings`, `submitListing`, `deleteListing` |
| [BillboardListingRepository](../../backend/src/main/java/com/theadbasket/backend/owner/BillboardListingRepository.java) | JPA | Scope reads and lock a deletion target | `findByUserIdOrderByCreatedAtDesc`, `findByIdAndUserIdForUpdate` |
| [OwnerOnboardingController](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerOnboardingController.java) | Web | Supply the principal ID | `getOnboardingStatus` |
| [OwnerOnboardingService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerOnboardingService.java) | Service | Derive five independent flags | `getStatus` |

## 5. Configuration, Environment Variables & Constants

| Name / Property | Type | Default | Source | Purpose & Impact |
| --- | --- | --- | --- | --- |
| `app.listings.moderation-required` | Boolean | true | `LISTINGS_MODERATION_REQUIRED` in application.yml | Select Pending Approval or Active on valid submission |
| `app.media.base-url` | String | `/api/media` | `MEDIA_BASE_URL` in application.yml | Media URL mapping |
| `DAY_PHOTO.getMinCount()` | Integer | 2 | [MediaCategory](../../backend/src/main/java/com/theadbasket/backend/owner/MediaCategory.java) | Per-listing submission threshold |

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

All four calls require an OWNER bearer identity. They accept no request body or filter parameters. The path variable `id` is the billboard ID, never an owner selector.

| Method and path | Success | Failure specific to this operation |
| --- | --- | --- |
| `GET /api/owner/listings` | 200, array of [BillboardListingDto](../../backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingDto.java), possibly empty | Access errors below |
| `GET /api/owner/onboarding` | 200, [OwnerOnboardingStatusResponse](../../backend/src/main/java/com/theadbasket/backend/owner/dto/OwnerOnboardingStatusResponse.java) | Missing profile sets account and identity flags false |
| `POST /api/owner/listings/{id}/submit` | 200, resulting listing DTO | 400 for invalid state or too few photos, 404 for a missing or foreign listing |
| `DELETE /api/owner/listings/{id}` | 204, empty response | 400 for final listing, 404 for missing account or missing/foreign listing |

The list includes all lifecycle states. Each row includes identity, address, dimensions, location attributes, traffic and audience, pricing packages, minimum booking terms, status, rejection and suspension reasons, featured flag, media and creation time. The first marked cover supplies `coverPhotoUrl`, otherwise it is null. There are no quote, rating, view or revenue fields in this DTO.

Example checklist for an owner with a profile, GST number, a listing and one day photo but no owner block.

```json
{
  "accountRegistered": true,
  "identityDocsUploaded": true,
  "firstListingAdded": true,
  "photosUploaded": true,
  "availabilityConfigured": false,
  "completedSteps": 4,
  "totalSteps": 5
}
```

### 6.2 Internal Service Contracts / Events *(If Applicable)*

`getStatus` tests profile presence, nonblank GST, positive listing count, existence of any DAY_PHOTO across the owner and existence of an OWNER_BLOCKED range. [The block query](../../backend/src/main/java/com/theadbasket/backend/availability/BillboardAvailabilityBlockRepository.java) joins by billboard ID without a date cutoff. The DTO factory counts true flags. A new submission calls `NotificationService.createNotification` with a link to `/owners/dashboard?tab=listings`.

## 7. Data Model & Persistence

`owner_profiles` and `billboard_listings` trace to V2 and address normalisation to V3. Inventory joins data from `billboard_media` (V9) and `billboard_pricing_packages` (V11). The checklist also reads `billboard_availability_blocks` (V10). V16 adds featured support. See [Flyway migrations](../../backend/src/main/resources/db/migration). Progress is recomputed with no dedicated checklist table or service cache.

## 8. State & Lifecycle Management

- Both reads run in separate read-only transactions. They may observe different moments during a concurrent update.
- Submission is transactional. PENDING_APPROVAL and ACTIVE return unchanged. DRAFT and REJECTED require two DAY_PHOTO records on that listing. The service chooses the first by display order if a cover is missing, clears the rejection reason and saves PENDING_APPROVAL or ACTIVE. SUSPENDED fails the transition.
- Delete locks the user row first, then the owned listing, then checks the overall count. This serialises competing deletes for one owner. The service has no lifecycle filter on this operation. After commit it attempts cleanup of media and private document directories separately. Without active transaction synchronisation it cleans up synchronously.

## 9. Security, Authorization & Validation

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) restricts `/api/owner/**` to OWNER. Controllers use `AuthenticatedUser.id()`. Submit compares the listing's user ID with the principal. Delete includes both IDs in the locked lookup. Both treat another owner's listing as missing. Use the owner endpoint only for private inventory.

## 10. Error Handling & Observability

Missing authentication yields 401 and a different role yields 403. The application exception handler maps `BadRequestException` to 400 (`MINIMUM_DAY_PHOTOS_REQUIRED`, `INVALID_STATUS_TRANSITION`, `LISTING_MIN_REQUIRED`) and `ResourceNotFoundException` to 404 (`BILLBOARD_NOT_FOUND` or `ACCOUNT_NOT_FOUND`). The service logs listing and user IDs for submission and deletion. A cleanup error is logged separately and cannot reverse an already committed deletion.

## 11. Dependencies

Spring MVC and Security, Spring Data JPA, the owner, user, media and availability repositories, notification creation and `FileStorageService`. The [profile service](owner-profile-backend.md) reads the same profile record.

## 12. Known Limitations, Trade-offs & Technical Debt

`getActiveListings` is a separate query. Replacing the owner read with it would hide drafts and rejected inventory. [BillboardStatus](../../backend/src/main/java/com/theadbasket/backend/owner/BillboardStatus.java) contains neither AVAILABLE nor BOOKED. Booking dates require availability data. The submission notification uses review wording even when moderation is disabled.

## 13. Local Testing & Verification

From `backend/` with the project's Java and integration test prerequisites, run the following Maven selection.

```sh
mvn -Dtest=OwnerListingControllerTest,OwnerListingServiceTest,OwnerOnboardingControllerTest,OwnerMediaSyncIntegrationTest test
```

In the [owner test package](../../backend/src/test/java/com/theadbasket/backend/owner), `OwnerListingControllerTest.java` covers authentication, role checks and ordered results. `OwnerListingServiceTest.java` checks mapping, the last-listing rule and cleanup on commit versus rollback. `OwnerOnboardingControllerTest.java` exercises fresh and fully configured accounts. `OwnerMediaSyncIntegrationTest.java` submits with media and resubmits after rejection. These suites were inspected and have not been run for this document.
