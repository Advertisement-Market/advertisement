# Frontend Technical Document: Owner Profile and Notification Preferences

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | [OwnerDashboard](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx) · SettingsPage |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Owner Profile and Notification Preferences](../functional/owner-profile-and-preferences.md) |
| Linked Backend Technical Doc | [Owner Profile and Notification Preferences](../backend/owner-profile-backend.md) |
| Related ADRs / PRs | [#72](../prs/PR-72-owner-profile-persistence.md) · [#74](../prs/PR-74-owner-profile-settings-frontend.md) · [#125](../prs/PR-125-flaky-notification-toggle-test.md) |

## 2. Purpose & Ownership Boundaries

`SettingsPage` handles two independent edits inside the owner dashboard. A profile save updates identity shared across the app. A preference change writes a complete set of checkboxes immediately. The parent owns tab navigation and the sidebar name. Billing actions only call `showToast`.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page Component | Auth / Role Guard | Description |
| --- | --- | --- | --- |
| `/owners/dashboard?tab=settings` | OwnerDashboard → SettingsPage | OWNER | Sidebar Profile, avatar menu Profile or the GST checklist link |

The visible label is Profile. Keep `settings` as the query value. [AppRoutes](../../frontend/src/router/AppRoutes.jsx) applies the owner guard. [Dashboard navigation](owner-dashboard-frontend.md) replaces the current history entry.

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["OwnerDashboard"] --> B["SettingsPage"]
    B --> C["Controlled identity and company fields"]
    C --> D["Save Changes"]
    D -->|Saved name| E["Sidebar via onSaveName"]
    D -->|Saved identity| F["AuthProvider via updateUser"]
    B --> G["Notification checkboxes"]
    G --> H["Local preference state and PUT"]
    B --> I["Static Current Plan"]
```

## 4. Key Components, Hooks & Utilities

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| --- | --- | --- | --- |
| `OwnerDashboard.jsx` | Page | Render current tab and receive display name | `onSaveName={setUserName}` |
| `SettingsPage` | Component | Seed and load values, save, reconcile checkboxes | `userId`, `saving`, `prefsState`, `prefSeqRef` |
| [ownerProfileApi.js](../../frontend/src/features/owner/ownerProfileApi.js) | Axios wrapper | Unwrap response data for the four requests below | Profile patch or all four flags |
| [AuthProvider.jsx](../../frontend/src/context/AuthProvider.jsx) | Context | Merge partial identity with the cached user | `updateUser(partial)` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | String | Empty | [apiClient.js](../../frontend/src/lib/apiClient.js) | Shared API base |
| `prefsState` | Boolean map | First three true, digest false | SettingsPage | Values before GET resolves |
| `ab_user` | JSON | Session-dependent | [authStorage.js](../../frontend/src/lib/authStorage.js) | Cached identity updated after a successful save |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

The component reads `user` and `updateUser` through `useAuth`. On successful PATCH, the response resets the five editable values. `updateUser` merges first name, last name and phone into the current user. `onSaveName` sends the trimmed full name to the sidebar. The profile response does not replace the entire auth record.

### 6.2 API Endpoints Consumed

| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| --- | --- | --- | --- |
| `GET /api/owner/profile` | getProfile | Replace seeded values | Reads five editable fields plus email and gstNumber |
| `PATCH /api/owner/profile` | updateProfile | Explicit save | Sends all five fields below and receives the full profile |
| `GET /api/owner/notification-preferences` | getNotificationPreferences | Replace initial choices | Four booleans |
| `PUT /api/owner/notification-preferences` | updateNotificationPreferences | Persist one UI action | Sends and receives all four booleans |

Example payload from Save Changes with the optional phone cleared.

```json
{
  "firstName": "Asha",
  "lastName": "Rao",
  "phone": "",
  "companyName": "City Media",
  "city": "Pune"
}
```

`email` and `gstNumber` are read-only. Address lines, company phone and other extended API fields stay outside this form.

## 7. State Management, Data Flow & Form Validation

1. Seed first name, last name, email and phone from the cached user. Company, GST and city begin empty. With a user ID, start both GETs independently. The effect depends on `userId` and `showToast`. Its cleanup ignores late load results after unmount or dependency change.
2. Save submits current values without a local schema validator. Only the button is disabled while saving. The response sets editable fields. A same-ID identity refresh does not by itself restart this effect.
3. `togglePref(key)` increments `prefSeqRef`, flips the selected value locally and sends the new object. Only the latest successful PUT replaces state. A rejection uses a functional update to restore the attempted key to its previous value, leaving other keys untouched.

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI Behavior |
| --- | --- | --- |
| Initial load | One or both reads pending | Seed values and checkboxes remain interactive. No dedicated loading gate. |
| Missing value | Empty or null field | Controlled input uses an empty string. Phone and GST have fallback placeholders. |
| Read fails | Either GET rejects | Toast for the failed read. The other can still complete. |
| Saving | PATCH pending | Save Changes reads Saving... until finally clears the flag. |
| Validation or network error | PATCH rejects | Inputs retain edits. `apiErrorMessage` prefers the first field error, then server message, mapped code, network or fallback text. |
| Toggle fails | PUT rejects | Revert the affected key and show a toast. |
| Access failure | Session expired or role denied | Shared client retries eligible 401s. Requests that still reject use the relevant catch handler. |

## 9. Security, Accessibility & Performance

The server derives ownership from the authenticated session. The menu button exposes expanded state and the menu closes on Escape or outside click. Checkboxes sit inside labels. Text labels are adjacent to inputs without explicit `htmlFor` bindings. Profile edits cause no per-keystroke requests. Each checkbox change sends one PUT.

## 10. Dependencies

React hooks, React Router, the shared Axios client, ToastContext and AuthContext. [Dashboard data](../../frontend/src/pages/OwnerDashboard/data.jsx) maps the Profile entry to `settings`.

## 11. Known Limitations, Trade-offs & Technical Debt

A late GET can replace an early edit. Saving after a failed preferences read may send defaults for untouched keys. The sequence check covers successful PUT responses only. A stale failure can still affect a later change to the same key. It cannot order database commits. Reopen Profile to inspect persisted choices when concurrent updates disagree.

## 12. Local Testing & Verification

From `frontend/` run the following suites.

```sh
npm test -- src/pages/OwnerDashboard/OwnerDashboard.profile.test.jsx src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx src/context/AuthProvider.test.jsx
```

[Profile navigation tests](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.profile.test.jsx) cover dropdown behaviour and navigation. [Profile API tests](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx) mock persistence and check hydration, locked fields, save failure, identity updates, full toggle payloads, rollback and superseded success. [AuthProvider tests](../../frontend/src/context/AuthProvider.test.jsx) check the cached user merge. These tests do not establish backend commit ordering. Suite execution is pending.
