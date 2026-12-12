# Backend + Frontend Technical Document: Owner Dashboard Onboarding Checklist from Real Account State

- **PR Link / Ticket:** Advertisement-Market/advertisement#127
- **Branch:** `feat/owner-onboarding-real-state`
- **Date:** 2026-12-12
- **Module / Package:**
  - `backend/src/main/java/com/theadbasket/backend/owner`
  - `backend/src/main/java/com/theadbasket/backend/owner/dto`
  - `backend/src/main/java/com/theadbasket/backend/availability`
  - `frontend/src/features/owner/ownerProfileApi.js`
  - `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & Business Requirements

- **Goal:** Make the Owner Dashboard Overview "get started" onboarding checklist reflect the signed-in owner's **real account state** instead of a hardcoded demo array (`ONBOARD_STEPS`), so the per-step completion marks, the progress count, and the progress bar are accurate.
- **User Impact:**
  - **Billboard Owners** opening their dashboard now see which onboarding steps they have genuinely completed (account registered, GST uploaded, first listing added, verification photos uploaded, availability configured), an accurate **"X of 5 done"** count, and a progress bar driven by live data.
  - Each **incomplete** step is a deep-link to exactly where it is completed, so the checklist becomes actionable instead of decorative.
  - The card **auto-hides** once every step is complete, removing permanent clutter from the Overview for established owners, while remaining manually dismissible at any time.
- **Core Requirements Addressed (issue #107):**
  1. Drive each step's done-state from real account data rather than static values.
  2. Reflect the real progress count ("X of 5 done").
  3. Deep-link each incomplete step to the relevant page/flow.
  4. Auto-hide the card when onboarding is complete.

---

## 2. Backend — `GET /api/owner/onboarding`

A dedicated read-only endpoint computes all five step states server-side, keeping the dashboard as a single consumer of one authoritative payload (instead of issuing N+1 per-listing availability calls or widening the shared `BillboardListingDto`).

**Response (`OwnerOnboardingStatusResponse`):**

```json
{
  "accountRegistered": true,
  "identityDocsUploaded": true,
  "firstListingAdded": true,
  "photosUploaded": false,
  "availabilityConfigured": false,
  "completedSteps": 3,
  "totalSteps": 5
}
```

**Derivation (`OwnerOnboardingService.getStatus`, `@Transactional(readOnly = true)`):**

| Step | Source of truth |
| --- | --- |
| `accountRegistered` | the owner has a profile row |
| `identityDocsUploaded` | the profile has a non-blank GST number |
| `firstListingAdded` | `BillboardListingRepository.countByUserId > 0` |
| `photosUploaded` | at least one `DAY_PHOTO` media exists across any of the owner's listings |
| `availabilityConfigured` | at least one `OWNER_BLOCKED` availability block exists for the owner |

`completedSteps` is the count of true flags; `totalSteps` is fixed at 5 via the `OwnerOnboardingStatusResponse.of(...)` factory.

**New components:**
- `OwnerOnboardingController` — `GET /api/owner/onboarding`, `@AuthenticationPrincipal` → `principal.id()`; `ROLE_OWNER` only.
- `OwnerOnboardingService` — computes the flags from one profile load plus three existence/count queries.
- `OwnerOnboardingStatusResponse` — immutable record + `of(...)` factory.
- `BillboardMediaRepository.existsByBillboard_User_IdAndCategory(Long userId, MediaCategory category)` — day-photo existence across the owner's listings (nested Spring Data traversal).
- `BillboardAvailabilityBlockRepository.existsOwnerBlockForUser(Long userId, AvailabilityBlockType blockType)` — JPQL join from the availability block to the owning listing's user; only owner-set blocks count (advertiser holds and confirmed bookings are excluded).

No database migration is required — the endpoint reads existing tables.

---

## 3. Frontend — Overview card

- `ownerProfileApi.getOnboardingStatus()` calls the new endpoint.
- The Overview fetches the status on mount (guarded by an `active` flag to avoid setting state after unmount; failures leave the card hidden rather than showing stale demo data).
- `ONBOARD_STEPS` (in `data.jsx`) now holds only step **metadata** — a `key` that maps to the response boolean, a display `label`, and a deep-link target (`nav` page key or `action`). The done-flags come from the API.
- Rendering:
  - Each step shows its real done-state; incomplete steps that have a target get an `actionable` class, `role="button"`, `tabIndex={0}`, and `Enter`/`Space` keyboard activation.
  - A progress bar plus an **"X of 5 done"** count, both from `completedSteps` / `totalSteps`.
  - Deep-links: Upload GST & PAN → Profile (`onNav('settings')`), Add first listing → new-listing flow (`onAddListing`), Upload photos → My Listings (`onNav('listings')`), Set availability calendar → Availability Calendar (`onNav('calendar')`).
  - The card auto-hides when `completedSteps >= totalSteps`, and stays manually dismissible.

---

## 4. Testing

- **Backend:** `OwnerOnboardingControllerTest` (`@SpringBootTest` + `MockMvc`, H2, `@ActiveProfiles("test")`) — seeds a fully-onboarded owner (GST + listing + `DAY_PHOTO` + `OWNER_BLOCKED` → all five true, `completedSteps` 5) and a freshly-registered owner (profile only → only `accountRegistered`, `completedSteps` 1), plus 401 (unauthenticated) and 403 (advertiser). This exercises the endpoint and both new queries end-to-end. Result: 4/4 pass.
- **Frontend:** `OwnerDashboard.onboarding.test.jsx` — per-step done-state and the "X of 5 done" count, deep-link navigation on clicking an incomplete step, auto-hide when complete, and manual dismiss. The profile-tab tests stub `getOnboardingStatus` because the Overview mounts first. Result: 4/4 pass; full `test:coverage` suite 401/401; Prettier `--check` and ESLint clean.

---

## 5. Notes & Follow-ups

- The owner profile has no PAN column today, so the "Upload GST & PAN" step is satisfied by the GST number alone. If a PAN field is added later, `OwnerOnboardingService` can require both without any frontend change.
- "Availability configured" means the owner has blocked at least one range (`OWNER_BLOCKED`) — the clearest signal that they have actually used the calendar, rather than merely that bookings exist.
