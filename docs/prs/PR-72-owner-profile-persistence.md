# Backend Technical Document: Owner Profile & Notification Preference Persistence

- **PR Link / Ticket:** [PR #72](https://github.com/Advertisement-Market/advertisement/pull/72) (Phase 1 of [Issue #71](https://github.com/Advertisement-Market/advertisement/issues/71))
- **Author:** @AshuLaley
- **Date:** 2026-12-01
- **Module / Package:** `backend/src/main/java/com/theadbasket/backend/owner`, `backend/src/main/resources/db/migration`

---

## 1. Overview & Problem Statement

In the Billboard Owner Portal (`/owners/dashboard?tab=settings` → Profile), the Owner Profile and
Notifications cards are client-side mockups. The Profile tab never fetches the persisted
`OwnerProfile` / `User` / `Address` data (Business Name and GST render as empty placeholders, City
is a static five-item list), "Save Changes" only mutates local React state, and the four
notification checkboxes have no backing table or API.

This change delivers **Phase 1** of the feature: the backend persistence and REST API the Profile
page needs. The frontend wiring (controlled inputs, `AuthContext` refresh, auto-saving checkboxes)
is a separate follow-up PR, so this PR references Issue #71 without closing it.

Field naming is standardized on the Issue §3.2 / DDL set
(`newQuoteRequests`, `tenderBoardMatches`, `paymentConfirmations`, `weeklyDigest`), resolving the
naming mismatch raised in the issue review.

---

## 2. Database Changes

`V12__create_owner_notification_preferences.sql` adds one preference row per owner:

- `owner_id` → `owner_profiles(id)` with an **explicitly named** foreign key
  `fk_owner_notif_prefs_owner` and `ON DELETE CASCADE`, matching the naming convention used by
  `V2`/`V3`/`V5`/`V10`/`V11`.
- Four `BOOLEAN NOT NULL` flags with defaults (`new_quote_requests`, `tender_board_matches`,
  `payment_confirmations` default `TRUE`; `weekly_digest` defaults `FALSE`).
- `created_ts` / `updated_ts` timestamps and `uq_owner_notif_prefs UNIQUE (owner_id)`, which also
  indexes `owner_id` lookups.

No migration is required for the profile read/update path — it reuses the existing `users`,
`owner_profiles` and `addresses` tables.

## 3. Backend Changes

### 3.1 Entity & repository

`OwnerNotificationPreference` is a `@OneToOne` to `OwnerProfile` via `owner_id`, with
`@EntityListeners(AuditingEntityListener.class)` plus `@CreatedDate` (`updatable = false`) and
`@LastModifiedDate`, so Hibernate populates both timestamp columns and never inserts `NULL` into the
`NOT NULL` `created_ts`. `OwnerNotificationPreferenceRepository.findByOwnerUserId(Long)` resolves a
row from the signed-in user id.

### 3.2 Service

`OwnerProfileService` holds the logic:

- `getProfile(userId)` loads the `OwnerProfile` (with its `User` and `Address`) and maps it to
  `OwnerProfileResponse`; a missing profile yields `OWNER_PROFILE_NOT_FOUND` (404).
- `updateProfile(userId, request)` is a partial update. A `null` field keeps the stored value; a
  blank value for a `NOT NULL`-backed field (`firstName`, `companyName`, `addressLine1`, `city`,
  `state`, `pincode`) is collected into a `400` field-error response before any mutation; optional
  fields clear to `NULL` when blank. `email` and `gstNumber` are absent from the request DTO, so
  they can never be mutated here.
- `getNotificationPreferences(userId)` returns a stored row or, when none exists, an **in-memory
  default DTO without writing**. `updateNotificationPreferences(userId, dto)` upserts. Because GET
  never writes, concurrent reads (e.g. React StrictMode double-mount) cannot race on
  `uq_owner_notif_prefs`.

### 3.3 Controller

`OwnerProfileController` (a dedicated controller, not an extension of `OwnerListingController`)
exposes the routes under `/api/owner/**`, which Spring Security already restricts to
`ROLE_OWNER`. It uses the established `@AuthenticationPrincipal AuthenticatedUser` pattern and
`@Valid @RequestBody` DTOs.

## 4. API Contracts

| Method | Path | Auth | Behaviour |
| :--- | :--- | :--- | :--- |
| GET | `/api/owner/profile` | OWNER | Combined user + company + address profile |
| PATCH | `/api/owner/profile` | OWNER | Partial update; `email`/`gstNumber` guarded; blank required field → 400 |
| GET | `/api/owner/notification-preferences` | OWNER | Four flags; defaults when no row (no write) |
| PUT | `/api/owner/notification-preferences` | OWNER | Full replacement; all four flags `@NotNull` → 400 if omitted |

The preference DTO uses boxed `Boolean` with `@NotNull` on every field, so a PUT that omits a flag
is rejected rather than silently resetting it to `false`.

## 5. Decisions & Scope Boundaries

- **Lazy-create on read avoided.** Defaults are returned in memory on GET; only PUT writes a row.
  Existing owners therefore need no backfill, and there is no GET/GET insert race.
- **Guarded fields.** `email` and `gstNumber` are intentionally not part of
  `OwnerProfileUpdateRequest`; changing them is out of scope and would need a verification flow.
- **Frontend deferred.** `SettingsPage` wiring, `ownerProfileApi.js`, the `AuthContext`
  name/phone refresh, and the controlled-checkbox auto-save are Phase 2 of Issue #71.

## 6. Verification & Automated Test Coverage

| Test / Check | Command | Result |
| :--- | :--- | :--- |
| Service logic (new) | `cd backend; mvn -o test -Dtest=OwnerProfileServiceTest` | 10 / 10 passed |
| Endpoint integration (new) | `cd backend; mvn -o test -Dtest=OwnerProfileControllerTest` | 13 / 13 passed |
| Test sources compile | `cd backend; mvn -o test-compile` | success |

`OwnerProfileServiceTest` covers field mapping, partial/blank/optional update rules, the preference
defaults-without-write, upsert create-vs-update, and the 404 paths. `OwnerProfileControllerTest`
covers the HTTP `200/400/401/403/404` matrix, the guarded `email`/`gstNumber` fields, persistence
read-back, and the preference defaults and PUT replacement.
