# Frontend Technical Document: Google Sign-In and One Tap

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | `frontend/src/features/auth` and the shared auth contexts |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-01 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Google Sign-In and One Tap](../functional/google-sign-in-and-one-tap.md) |
| Linked Backend Technical Doc | [Google credential exchange](../backend/google-sign-in-backend.md) |
| Related ADRs / PRs | [#22 · FedCM and One Tap](../prs/PR-22-google-fedcm-onetap-support.md) · [#26 · Refresh cookie](../prs/PR-26-httponly-cookie-auth.md) |

## 2. Purpose & Ownership Boundaries

The frontend loads Google Identity Services (GIS), renders the button, requests One Tap and forwards the credential. Both handlers use the same session action. The server chooses the account and role. The browser and Google control whether a prompt actually appears.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page Component | Auth / Role Guard | Description |
| --- | --- | --- | --- |
| Shared dialog | `AuthModal` | Google client ID configured | Login and registration tabs render the Google button. |
| Application shell | `GoogleOneTap` | Configured and signed out | [App.jsx](../../frontend/src/App.jsx) mounts it beside the routes. It renders no page content. |

There is no dedicated Google callback route. The credential returns through a JavaScript callback.

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["App and providers"] --> B["GoogleOneTap"]
    A --> C["Page with AuthModal"]
    C --> D["LoginView or RegisterView"]
    D --> E["GoogleButton"]
    B -->|Prompt| F["Shared GIS initializer"]
    E -->|Button| F
    F --> G["Latest registered callback"]
    G --> H["AuthProvider.loginWithGoogle"]
    H --> I["authApi.google"]
```

## 4. Key Components, Hooks & Utilities

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| --- | --- | --- | --- |
| [AuthModal.jsx](../../frontend/src/features/auth/AuthModal/AuthModal.jsx) | Dialog | Both views call `handleGoogle`. Routes errors to the active tab. | `onGoogle(idToken)` |
| [GoogleButton.jsx](../../frontend/src/features/auth/GoogleButton.jsx) | Component | Renders the provider button into a ref. Keeps current callbacks in refs. | `onCredential`, optional `onError`, `text` |
| [GoogleOneTap.jsx](../../frontend/src/features/auth/GoogleOneTap.jsx) | Effect | Calls `prompt()` while eligible and requests cancellation on cleanup. | `isAuthenticated`, `loginWithGoogle`, `close` |
| [googleIdentity.js](../../frontend/src/features/auth/googleIdentity.js) | Module | Caches script loading and GIS initialization. Routes credentials to one handler. | `loadGsi()`, `initGoogleIdentity(onCredential)` |
| [AuthProvider.jsx](../../frontend/src/context/AuthProvider.jsx) | Context | Calls the API, persists the session, resets the expiry guard and sets the current user. | `loginWithGoogle(idToken)`, `applySession(response)` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | String | Empty | [config.js](../../frontend/src/lib/config.js) | A non-empty value enables Google controls at build time. It must match the backend audience. |
| `VITE_API_URL` | String | Empty | [apiClient.js](../../frontend/src/lib/apiClient.js) | Empty uses relative requests. Axios enables `withCredentials`. |
| `use_fedcm_for_prompt` | Boolean | true | `googleIdentity.js` | Request browser-mediated One Tap. |
| `auto_select`, `cancel_on_tap_outside` | Boolean | Both false | `googleIdentity.js` | GIS initialization choices. |
| `ab_access_token`, `ab_user` | Strings | Absent | [authStorage.js](../../frontend/src/lib/authStorage.js) | AdBasket access token and serialized user. New sessions remove legacy `ab_refresh_token`. |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

`GoogleButton` takes an ID-token callback. The two tabs pass `signin_with` and `signup_with` respectively. The component defaults to `continue_with`, clamps the width to 200–400 px and uses 320 px if the host width is unavailable. Its optional error callback handles initialization failure.

Both entry points call `useAuth().loginWithGoogle(idToken)`. The modal calls `handleClose()` after success. One Tap calls `useAuthModal().close()` directly. Both use the toast context. Neither handler requests navigation.

### 6.2 API Endpoints Consumed

| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| --- | --- | --- | --- |
| `POST /api/auth/google` | [authApi.google(idToken)](../../frontend/src/features/auth/authApi.js) | Exchange the Google credential for an AdBasket session | Sends `{ idToken }` and unwraps `response.data`. HTTP 200 includes the user and application tokens. The browser handles Set-Cookie. |

The request omits tab name, role, password and registration form values. A 401 follows the default auth-endpoint exclusion from automatic refresh. See the [backend contract](../backend/google-sign-in-backend.md#61-rest-endpoints).

## 7. State Management, Data Flow & Form Validation

1. `loadGsi()` reuses an existing GIS global or appends the asynchronous script from `https://accounts.google.com/gsi/client`. Concurrent calls share a promise.
2. `initGoogleIdentity()` replaces the module-level handler on each call. GIS initializes once. Its callback forwards only a truthy `resp.credential` to the current handler.
3. The Google button sits outside the local form. Email, password and consent fields from that form are not part of this exchange. The server validates the credential.
4. `applySession()` stores the AdBasket credentials and user through the shared storage helper. It resets the session-expiry guard and sets React user state. `isAuthenticated` is derived from that user.

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI Behavior |
| --- | --- | --- |
| Hidden | Missing client ID | No button or One Tap prompt. |
| Loading | GIS script pending | The button host reserves 44 px. The One Tap component renders nothing. |
| Submitting | Modal callback starts | Clears both tab errors and sets `submitting`. The local form submit button is disabled. No disabled prop is passed to GIS. |
| Success | Session applied | Toast “You're signed in with Google.”, then close. |
| Button failure | Initialization rejects | “Google sign-in is unavailable right now.” |
| Modal rejection | API, network or session error | `apiErrorMessage` supplies the tab alert and error toast. The finally block clears `submitting`. |
| One Tap rejection | Its credential handler catches a failed login | No error toast. The visitor can use the dialog. This catch does not wrap script loading. |

## 9. Security, Accessibility & Performance

No application storage call saves the Google credential. The AdBasket access token is JavaScript-readable in local storage. Keep both tokens out of console output and screenshots. The provider renders its control into an emptied host. React renders the dialog's error text with `role="alert"`.

The dialog manages focus, Tab, Escape and focus restoration. Verify keyboard interaction with the provider control in a browser. Shared script loading avoids duplicate downloads. The button effect reruns when its text changes.

## 10. Dependencies

React effects and refs, Google Identity Services, the application auth, modal and toast contexts, Axios and local storage. See [local login](auth-login.md) for the shared dialog and [registration](registration-frontend.md) for the separate registration forms.

## 11. Known Limitations, Trade-offs & Technical Debt

- GIS has one callback. The last initializer wins, and unmounting the button does not restore a prior handler. Check which handler receives a result when opening or closing the dialog during a prompt.
- A rejected loader promise stays cached. The button catches initialization failure. One Tap attaches only a success continuation to initialization.
- A successful server response can still be followed by a storage error. When investigating a UI failure, check whether the POST already succeeded.

## 12. Local Testing & Verification

| Existing test file | Verified coverage in source |
| --- | --- |
| [OwnerRegister.test.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx) | Google member onboarding fields and shared dialog behavior. Its mocked login action does not exercise GIS. |
| [apiClient.test.js](../../frontend/src/lib/apiClient.test.js) | Auth-family refresh exclusion, explicit current-user opt-in and error mapping. |
| [AuthProvider.test.jsx](../../frontend/src/context/AuthProvider.test.jsx) | Updating cached user fields while preserving identity and credentials. |

Run from the repository root with frontend dependencies installed.

```bash
cd frontend
npm test -- src/lib/apiClient.test.js src/context/AuthProvider.test.jsx src/pages/OwnerRegister/OwnerRegister.test.jsx
npm run lint
npm run build
```

No dedicated GIS browser suite was identified. For focused checks, mock the GIS global and API separately. Inspect which callback fires after a tab switch, a dismissed prompt and a rejected exchange. Repeat with a configured test client before claiming live One Tap coverage.
