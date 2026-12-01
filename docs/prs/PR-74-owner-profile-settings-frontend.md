# Frontend Technical Document: Owner Profile Tab Wiring

- **PR Link / Ticket:** [PR #74](https://github.com/Advertisement-Market/advertisement/pull/74) (Phase 2 of [Issue #71](https://github.com/Advertisement-Market/advertisement/issues/71))
- **Author:** @AshuLaley
- **Date:** 2026-12-01
- **Module / Package:** `frontend/src/features/owner`, `frontend/src/context`, `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & Problem Statement

The Billboard Owner Portal **Profile** tab (`/owners/dashboard` → avatar → Profile) was a
client-side mockup: Business Name and GST rendered as empty placeholders, City was a static
five-item `<select>`, "Save Changes" only mutated local React state, and the four notification
checkboxes had no persistence.

This change delivers **Phase 2** of [Issue #71](https://github.com/Advertisement-Market/advertisement/issues/71):
the frontend wiring over the persistence API added in
[PR #72](https://github.com/Advertisement-Market/advertisement/pull/72). It is based on the
`feat/owner-profile-persistence` branch so the diff here is frontend-only. The PR references Issue
#71 without closing it — the issue closes once both the backend (#72) and this frontend land.

---

## 2. Frontend Changes

### 2.1 API client

`features/owner/ownerProfileApi.js` (new) wraps the four endpoints behind the shared Axios
instance:

- `getProfile()` → `GET /api/owner/profile`
- `updateProfile(payload)` → `PATCH /api/owner/profile`
- `getNotificationPreferences()` → `GET /api/owner/notification-preferences`
- `updateNotificationPreferences(payload)` → `PUT /api/owner/notification-preferences`

### 2.2 Cached-identity refresh

A profile save can change the signed-in user's name/phone, which the navbar avatar and greeting
read from `useAuth().user`. To keep that cache fresh:

- `lib/authStorage.js` gains `setUser(user)` (persists to the `ab_user` localStorage key).
- `context/AuthProvider.jsx` gains `updateUser(partial)`, which merges a partial patch into the
  current user and writes it through `authStorage.setUser`.
- `context/AuthContext.js` documents `updateUser` in the `AuthValue` typedef.

### 2.3 Profile tab

`pages/OwnerDashboard/OwnerDashboard.jsx` — `SettingsPage` is now controlled and API-backed:

- On mount it loads `getProfile()` and `getNotificationPreferences()` (with an `active` cleanup
  flag to ignore late responses after unmount).
- **Save Changes** PATCHes the editable set (`firstName`, `lastName`, `phone`, `companyName`,
  `city`), then calls `updateUser(...)` to refresh the cached identity and shows a success toast.
  `email` and `gstNumber` are **read-only** inputs and are never part of the payload (they are
  guarded server-side).
- City is now a free-text input (previously a hardcoded five-option `<select>`).
- Notification checkboxes toggle **optimistically**, persist via PUT with the full preference set,
  and roll back with an error toast if the request fails.

---

## 3. API Contracts Consumed

| Method | Path | Behaviour |
| :--- | :--- | :--- |
| GET | `/api/owner/profile` | Hydrates the form fields |
| PATCH | `/api/owner/profile` | Saves editable fields; `email`/`gstNumber` omitted |
| GET | `/api/owner/notification-preferences` | Hydrates the four checkboxes |
| PUT | `/api/owner/notification-preferences` | Persists the full flag set on each toggle |

---

## 4. Decisions & Scope Boundaries

- **Optimistic toggles with rollback.** Checkboxes flip immediately for responsiveness and revert
  on a failed PUT, so the UI never drifts from the persisted state.
- **Guarded fields mirrored in the UI.** Because the backend refuses `email`/`gstNumber` edits,
  the inputs are rendered read-only rather than editable-then-rejected.
- **Stacked on #72.** This branch is based on `feat/owner-profile-persistence`; merging #72 first
  keeps this PR's diff limited to the frontend.

---

## 5. Verification & Automated Test Coverage

| Test / Check | Command | Result |
| :--- | :--- | :--- |
| Profile tab component (updated) | `cd frontend; npx vitest run src/pages/OwnerDashboard/OwnerDashboard.profile.test.jsx` | 6 / 6 passed |
| Profile tab API wiring (new) | `cd frontend; npx vitest run src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx` | 7 / 7 passed |
| Full frontend suite | `cd frontend; npm test` | 351 passed |
| Lint & format | `cd frontend; npm run lint` | clean |

`OwnerDashboard.profileApi.test.jsx` covers loading persisted data into the fields, read-only
`email`/`gstNumber`, a PATCH save that refreshes the cached user (payload excludes `email`/`gst`),
the save error toast, reflecting persisted preferences, persisting a toggle via PUT with the full
set, and rolling back an optimistic toggle when the PUT fails.
