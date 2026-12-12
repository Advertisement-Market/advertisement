# Technical Document: Prevent Deleting the Owner's Last / Only Billboard

- **PR Link / Ticket:** #121 (closes #115)
- **Author:** @AshuLaley
- **Date:** 2026-12-11
- **Module / Route:** `backend/src/main/java/com/theadbasket/backend/owner` and `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & Problem

Per the 08 Dec discussion an owner should always keep at least one billboard listing. Before this change, `OwnerListingService.deleteListing` removed a listing with only an ownership check and no lower bound, so an owner could delete their way down to zero listings. A maximum cap already existed (`countByUserId` versus `MAX_LISTINGS_PER_OWNER`) but there was no minimum floor. This PR adds that floor on the server and mirrors it in the UI.

---

## 2. Backend Changes

- **`deleteListing` guard:** after the existing `findByIdAndUserIdForUpdate` ownership lookup, the service now checks `countByUserId(userId)`. When the owner has only one listing it throws `BadRequestException` with the new error code instead of deleting.
- **Per-owner serialization:** `deleteListing` first locks the owner's `User` row via `userRepository.findByIdForUpdate(userId)` (the same pattern `OwnerRegistrationService.onboardMember` uses). Without this, two concurrent `DELETE`s for different listing IDs by the same owner each lock only their own listing row, both read `countByUserId == 2` under READ COMMITTED, and both delete — leaving the owner with zero listings. Locking the user row first serializes concurrent deletes for a single owner so the minimum-listing guard always holds.
- **New error code:** `ErrorCode.LISTING_MIN_REQUIRED` mapped to `error.listing.minRequired` in `messages.properties` with the text "You must have at least one billboard listing." This follows the project's existing pattern where the handler resolves user-facing text centrally via `MessageSource`.
- **HTTP contract:** the endpoint `DELETE /api/owner/listings/{id}` returns `400 Bad Request` with `errorCode` `LISTING_MIN_REQUIRED` when the deletion would leave the owner with zero listings; it still returns `204 No Content` for a normal delete when the owner has two or more listings.

- **Decision flow (Mermaid):**
  ```mermaid
  graph TD
      Start[DELETE /api/owner/listings/id]
      Start --> Lock[Lock owner User row - serialize per-owner deletes]
      Lock --> Owned{Listing owned by user?}
      Owned -- No --> NotFound[404 BILLBOARD_NOT_FOUND]
      Owned -- Yes --> Count{countByUserId less than or equal to 1?}
      Count -- Yes --> Blocked[400 LISTING_MIN_REQUIRED]
      Count -- No --> Delete[Delete listing and clean media, 204]
  ```

---

## 3. Frontend Changes (My Listings)

- In the `Listings` component (`OwnerDashboard.jsx`), a derived flag `isOnlyListing = listings.length <= 1` disables the per-listing **Delete** button and sets a `title` tooltip reading "You must have at least one billboard listing" when the owner has a single listing.
- If a delete is still attempted (for example on a stale view), the existing catch in `handleDeleteListing` surfaces the server message through the error toast, because `apiErrorMessage` returns the backend `message` field.
- Deleting continues to work normally when the owner has two or more listings.

---

## 4. API Integration & Network Handling

- **Endpoint affected:** `DELETE /api/owner/listings/{id}`. No request or response shape changed; only a new `400` outcome was added for the last-listing case.
- **Client module:** no change to `ownerListingApi`; the new error is handled by the shared `apiErrorMessage` helper and the existing toast.

---

## 5. Verification & Testing Evidence

- **Backend tests:**
  - `OwnerListingServiceTest` — new `deleteListing_whenLastListing_throwsAndDoesNotDelete` asserts `LISTING_MIN_REQUIRED` is thrown and nothing is deleted; existing delete tests now stub `countByUserId` to return two so the success path still runs, and the shared setup leniently stubs the owner User-row lock. 22 tests pass.
  - `OwnerListingControllerTest` — new `deleteListing_lastListing_returns400AndKeepsListing` asserts the `400` and that the listing persists; the cascade-delete test now seeds a second listing. 43 tests pass.
  - `OwnerMediaSyncIntegrationTest` — the two end-to-end delete tests seed a second listing so physical-media cleanup is still verified. 18 tests pass.
  - `PostgresLockTimeoutIT` — the lock-timeout delete retry now seeds a second listing so the retry still returns `204`.
- **Frontend tests:** the `OwnerDashboard` suites pass. A new `last-listing Delete guard` describe adds two cases — the per-listing Delete button is disabled with the tooltip when the owner has a single listing, and enabled with no tooltip when they have more than one. Prettier `format:check` and ESLint are clean on the modified files.
- **Manual verification steps:**
  1. As an owner with a single listing, open My Listings and confirm the Delete button is disabled with the explanatory tooltip.
  2. Add a second listing and confirm Delete becomes available again.
  3. Call `DELETE /api/owner/listings/{id}` for the only listing and confirm a `400` with `errorCode` `LISTING_MIN_REQUIRED`.
