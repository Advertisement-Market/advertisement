# Frontend Technical Document: Session Management, Page Access and Logout

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | `frontend/src/context`, `lib`, `router` and `features/auth` |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-01 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Session management, page access and logout](../functional/session-management-and-logout.md) |
| Linked Backend Technical Doc | [Refresh, logout and current user](../backend/session-management-backend.md) |
| Related ADRs / PRs | [#26 · Refresh cookie](../prs/PR-26-httponly-cookie-auth.md) · [#55 · Route guards](../prs/PR-55-owner-route-protected-guards.md) |

## 2. Purpose & Ownership Boundaries

[Google sign-in](google-sign-in-frontend.md) and [password login](auth-login.md) both finish at `AuthProvider.applySession`. From there, React tracks the current user, the router decides which page to render and the Axios client handles request recovery. The API makes the final authorization decision.

## 3. Routes & Architecture

### 3.1 Routes Owned

[AppRoutes.jsx](../../frontend/src/router/AppRoutes.jsx) wraps six routes in [ProtectedRoute](../../frontend/src/router/ProtectedRoute.jsx). See [routes.js](../../frontend/src/lib/routes.js) for role destinations.

| Required role | Guarded paths | Signed-out destination |
| --- | --- | --- |
| `OWNER` | `/owners/dashboard`, `/owners/listings/new`, `/owners/listings/:id/edit` | `/owners` |
| `ADVERTISER` | `/advertisers/dashboard`, `/advertisers/campaigns/new`, `/advertisers/campaigns/:id/edit` | `/advertisers` |

The router mounts `/agencies/dashboard` directly. It has no `ProtectedRoute` wrapper at this revision.

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["AuthProvider"] --> B["AppRoutes"]
    B --> C["ProtectedRoute"]
    C -->|Allowed| D["Dashboard or editor"]
    C -->|Denied| E["Navigate with replace"]
    D --> F["Shared Axios client"]
    F -->|Renewed| G["Save credentials and update user"]
    G --> A
    F -->|Session rejected| H["SessionExpiryBridge"]
    H --> I["Clear user and request login view"]
    I --> C
```

Inside the router, the auth, toast and modal providers wrap the expiry bridge, One Tap and the route table. The arrows above show data flow across these components.

## 4. Key Components, Hooks & Utilities

| Source | Responsibility |
| --- | --- |
| [AuthProvider.jsx](../../frontend/src/context/AuthProvider.jsx) | Initialize `user`, expose `useAuth` actions, accept a refreshed user and listen for changes from other tabs. |
| [authStorage.js](../../frontend/src/lib/authStorage.js) | Read, write and clear the access token and user. Remove the legacy refresh key on session writes. |
| [apiClient.js](../../frontend/src/lib/apiClient.js) | Attach bearer credentials, decide refresh eligibility, share renewals, replay a request and report expiry. |
| [authApi.js](../../frontend/src/features/auth/authApi.js) | Provide `me()` and `logout()`. The interceptor makes the refresh call directly. |
| [App.jsx](../../frontend/src/App.jsx) and [AuthModalProvider.jsx](../../frontend/src/context/AuthModalProvider.jsx) | Connect the expiry callback to local cleanup, toast and login view state. |

## 5. Configuration, Environment Variables & Constants

| Name | Value or default | Use |
| --- | --- | --- |
| `VITE_API_URL` | Empty string | Relative URLs by default. Both Axios paths set `withCredentials: true`. |
| `ab_access_token`, `ab_user` | Local storage | Access JWT and serialized user. A missing or unreadable user yields `null`. |
| `ab_refresh_token` | Legacy local storage | Read only for the migration fallback during renewal. The current session writer removes it. |
| `ab_auth_refresh` | Web Lock name | Coordinates refresh across tabs where the browser supports locks. |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

- `ProtectedRoute({ role, redirectTo, children })` checks `isAuthenticated`, derived from `!!user`. A guest gets a toast and a replacement navigation. A role mismatch goes to `DASHBOARD_BY_ROLE[user.role]` or `/` without the guest toast.
- `applySession(response)` saves credentials, resets the expiry notification guard and sets `user`. The refresh callback sets the user after the interceptor has handled storage.
- `clearSessionLocal()` removes credentials and calls the [owner](../../frontend/src/pages/OwnerRegister/ownerDraftStorage.js) and [advertiser](../../frontend/src/pages/AdvertiserRegister/advertiserDraftStorage.js) draft cleanup helpers. Each scans its own prefix in the tab's `sessionStorage`.
- `logout()` starts the logout request, ignores its rejection and immediately calls `clearSessionLocal()`. The calling UI handles the toast and navigation.

### 6.2 API Endpoints Consumed

| Call | Input | Result |
| --- | --- | --- |
| `GET /api/owner/listings` | [getListings()](../../frontend/src/features/owner/ownerListingApi.js) via the shared client | Example of a request eligible for renewal. |
| `GET /api/auth/me` | `authApi.me()` sets `_allowRefresh: true` | Returns the user. No startup call was found in the app. |
| `POST /api/auth/refresh` | Plain `axios.post` with `{}` or a legacy `refreshToken` field, plus credentials | Save the access token and user. The browser handles the replacement cookie. |
| `POST /api/auth/logout` | Provider sends `{}` through `authApi.logout()` | On success the server returns 204 and expires the cookie. |

## 7. State Management, Data Flow & Form Validation

1. On reload, React reads `ab_user` synchronously. The request interceptor attaches the saved bearer token unless an authorization header already exists. No timer schedules renewal.
2. An initial `401` is eligible only with a request config and evidence of a session (failed bearer, saved access token or user). `_skipRefresh` wins. Normalized `/api/auth` paths require `_allowRefresh`, so a failed sign-in does not start recovery.
3. An eligible `401 SESSION_INVALID` goes straight to cleanup. Otherwise `_retry` caps replay and concurrent requests in a tab share `refreshInFlight`.
4. Inside the Web Lock, the client rereads storage. If a failed bearer exists and a different token is now stored, it adopts that token. Otherwise it requests rotation. Without Web Locks the same check runs without cross-tab serialization.
5. On success the client removes the stale header and calls `api(original)`. The request interceptor attaches the current token. A second ordinary `401` reaches the caller.
6. A `storage` event for `ab_user` or a clear event updates React in other tabs. This handler only rereads the user. It does not clear their tab-specific drafts.

## 8. UI States, Error Handling & Resilience

| Condition | Behavior |
| --- | --- |
| Original request returns 403, or an anonymous request returns 401 | Reject directly. No refresh or expiry notification. |
| Refresh returns 401 or 403 | Clear local credentials and drafts. Tag the error with `code: SESSION_EXPIRED`, `isSessionExpired: true` and `sessionReason`. Preserve `ACCOUNT_DISABLED` as a distinct reason. |
| Eligible 401 with `SESSION_INVALID` | Skip refresh. Use the same expiry path with reason `SESSION_INVALID`. |
| Network error, timeout or 5xx during refresh | Reject with the refresh error. Keep credentials and drafts. |
| User chooses Logout | [Owner dashboard](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx) and [advertiser dashboard](../../frontend/src/pages/AdvertiserDashboard/AdvertiserDashboard.jsx) show “You have been signed out.” and navigate home. Advertiser settings can veto logout through `confirmLeave` first. |

`SessionExpiryBridge` requests the login view and sends a disabled-account or expiry toast once per notification cycle. [OwnerRegister.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.jsx) recognizes the tagged error to avoid duplicating the submit message. A newly signed-out route can still issue its own redirect toast. [ToastProvider](../../frontend/src/context/ToastProvider.jsx) holds one message, so a later toast can replace the first.

## 9. Security, Accessibility & Performance

The saved user guides rendering only. Server checks still apply on each protected request. The browser manages the HttpOnly cookie. The response body also contains a refresh token, which `setSession` does not persist. Shared refresh avoids duplicate work in one tab. [Toast.jsx](../../frontend/src/components/ui/Toast/Toast.jsx) uses a polite live region with the status role. Verify keyboard focus and audible feedback after redirects when testing in a browser.

## 10. Dependencies

React context, React Router, Axios, Web Storage and optional Web Locks. The development proxy or deployed API must allow credentialed requests and the browser must accept the cookie.

## 11. Known Limitations, Trade-offs & Technical Debt

- Cached identity may be stale until an API call or storage update. A cookie alone does not satisfy the interceptor's session check.
- `openLogin()` sets view state. [HomeLayout.jsx](../../frontend/src/components/home/HomeLayout.jsx) conditionally mounts the modal, and [OwnerHome.jsx](../../frontend/src/pages/OwnerHome/OwnerHome.jsx) passes `withModal={false}`.
- Logout does not wait for revocation. The sign-out message confirms only local UI behavior. A failed storage write can also interrupt session persistence.
- Signing out ends the local AdBasket session. [GoogleOneTap](../../frontend/src/features/auth/GoogleOneTap.jsx) can request a prompt again when the user becomes unauthenticated and Google is configured.

## 12. Local Testing & Verification

| Existing suite | Relevant assertions |
| --- | --- |
| [apiClient.test.js](../../frontend/src/lib/apiClient.test.js) | JSON and multipart replay, opt-in and exclusions, concurrent requests, transient failures, invalid sessions and disabled accounts. |
| [ProtectedRoute.test.jsx](../../frontend/src/router/ProtectedRoute.test.jsx) and [AppRoutes.advertiser.test.jsx](../../frontend/src/router/AppRoutes.advertiser.test.jsx) | Allowed, guest and wrong-role dashboard paths. |
| [AuthProvider.test.jsx](../../frontend/src/context/AuthProvider.test.jsx) | Profile updates preserve the access token. Coverage is limited to `updateUser`. |
| [OwnerRegister.test.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx) | Suppression of duplicate expiry feedback during submission. |
| [Owner dashboard](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.profile.test.jsx) and [advertiser dashboard](../../frontend/src/pages/AdvertiserDashboard/AdvertiserDashboard.navigation.test.jsx) | Logout controls, navigation and advertiser cancellation with mocked auth actions. |

```bash
cd frontend
npm test -- src/lib/apiClient.test.js src/context/AuthProvider.test.jsx src/router/ProtectedRoute.test.jsx src/router/AppRoutes.advertiser.test.jsx src/pages/OwnerRegister/OwnerRegister.test.jsx src/pages/OwnerDashboard/OwnerDashboard.profile.test.jsx src/pages/AdvertiserDashboard/AdvertiserDashboard.navigation.test.jsx
```

For a browser check, open two signed-in tabs and observe request counts across expiry. Check the signed-out destination and draft storage in each tab separately. The component tests alone do not establish cross-tab behavior.
