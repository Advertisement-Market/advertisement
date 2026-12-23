# Frontend Technical Document: Email and Password Login

> **Scope:** Shared auth modal local login path and initial client session establishment.

## 1. Document Metadata & Source Map
| Field | Value |
| :--- | :--- |
| Module / Feature | `frontend/src/features/auth` with shared `context` and `lib` dependencies |
| Owner | Unassigned; team to confirm |
| Status | `Draft` |
| Last Verified | 2026-12-14 (static source review) |
| Linked Functional Doc | [Login — Functional Documentation](../functional/email-password-login.md) |
| Related ADRs / PRs | [#26](../prs/PR-26-httponly-cookie-auth.md), [#75](../prs/PR-75-fix-owner-register-auth-modal-styling.md), [#81](../prs/PR-81-living-doc-templates.md) |

## 2. Purpose & Ownership Boundaries
- **Owns:** Local login view, credential collection, submission/loading state, authentication feedback and modal dismissal.
- **Does NOT Own:** Credential verification, token issuance, global session persistence implementation, role routing or Google/password recovery flows. These are delegated to backend and shared frontend modules.

## 3. Routes & Architecture
### 3.1 Routes Owned
| Path | Page Component | Auth / Role Guard | Description |
| :--- | :--- | :--- | :--- |
| None (modal-based) | `AuthModal` within page/layout | No prior authentication | Shared login view controlled by context; no dedicated login route |

Mounted in `HomeLayout`, `PublicLayout`, `Browse`, `BrowseAgencies` and conditionally in `OwnerRegister`. `AuthModalProvider` owns view state, not the modal DOM.

### 3.2 Component Hierarchy
```mermaid
graph TD
    App --> AuthProvider
    AuthProvider --> ToastProvider
    ToastProvider --> AuthModalProvider
    AuthModalProvider --> AppRoutes
    AppRoutes --> Page[Page or layout]
    Page --> Nav[Sign-in entry point]
    Page --> Modal[AuthModal]
    Modal --> LoginView
    LoginView --> PasswordInput
    LoginView --> ErrorAlert
    Nav -. openLogin .-> AuthModalProvider
    Modal -. login .-> AuthProvider
```

## 4. Key Components, Hooks & Utilities
Paths relative to `frontend/src/`.

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| :--- | :--- | :--- | :--- |
| `components/home/HomeNavbar.jsx` | Component | Sign-in entry; `onSignIn ?? openLogin` | `onSignIn` optional override |
| `context/AuthModalProvider.jsx` / `AuthModalContext.js` | Context | Modal view state and actions | `openLogin()`, `close()`, `setView(view)` |
| `features/auth/AuthModal/AuthModal.jsx` | Component | Coordinates modal lifecycle and `handleLogin(formData)` | `submitVariant` |
| Same file / `LoginView`, `PasswordInput`, `ErrorAlert` | Internal components | Form, masking toggle, error display | `onSubmit`, `submitting`, `error`; password name/autocomplete |
| `features/auth/AuthModal/AuthModal.css` | Styles | Modal and form presentation | CSS classes/variables |
| `context/AuthProvider.jsx` / `AuthContext.js` | Context | `login()` delegates API and `applySession()` | `(email, password)`; `user`, `isAuthenticated` |
| `features/auth/authApi.js` | API wrapper | POST login; unwrap response data | `login(email, password)` |
| `lib/apiClient.js` | Axios client | Base URL, cookies, bearer interceptor, error mapping | `api`, `apiErrorMessage(err)` |
| `lib/authStorage.js` | Storage | Persist user/access token; remove legacy refresh token | `setSession({accessToken,user})`, `getUser()` |

## 5. Configuration, Environment Variables & Constants
| Name | Type | Default | Source | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_URL` | string | empty string | `lib/apiClient.js`, `import.meta.env` | Backend base URL; empty uses relative URLs |
| `withCredentials` | boolean | true | `lib/apiClient.js` | Credentialed requests and cookie handling |
| `ACCESS_KEY` | string | `ab_access_token` | `lib/authStorage.js` | JWT in localStorage |
| `USER_KEY` | string | `ab_user` | `lib/authStorage.js` | Serialized user in localStorage |
| `REFRESH_KEY` | string | `ab_refresh_token` | `lib/authStorage.js` | Legacy key removed on new session |
| `submitVariant` | string | `amber` | `AuthModal.jsx` | `primary` selects primary style; otherwise amber |

## 6. Contracts & Interfaces
### 6.1 Component Props & Context Contracts
- **Global Contexts Consumed:** `useAuthModal()` supplies `view`, `close`, `setView`; `useAuth()` supplies `login(email,password)`; `useToast()` supplies `showToast(message, type?)`.
- **Public Component Props:** `AuthModal({submitVariant = 'amber'})`. Internal `LoginView` receives `headingId`, `onSwitch`, `onForgot`, `onSubmit(FormData)`, `onGoogle`, `submitClass`, `submitting`, `error`.
- `PasswordInput` accepts `name`, `placeholder`, optional `minLength`, `autoComplete`; login does not supply a minimum-length rule.

### 6.2 API Endpoints Consumed
| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/login` | `authApi.login(email,password)` | Authenticate existing account | JSON `{email,password}`; 200 `AuthResponse` with tokens, expiry, user and nullable `initialListingId`; refresh cookie in response header |

Full API contract and error codes: [Login — Backend Technical Documentation](../backend/auth-login.md#6-public-contracts--interfaces). No path/query parameters.

## 7. State Management, Data Flow & Form Validation
- **Server State & Caching:** `AuthProvider.login()` calls `authApi.login().then(applySession)`. `applySession` persists session via `authStorage`, resets the expiry guard and updates `user`. Initial user is rehydrated from storage; storage events synchronize user state across tabs. Cached user is not proof of a valid backend session.
- **Local UI State:** Modal `view` is context state; `submitting` and `loginError` are local to `AuthModal`; `PasswordInput` owns `show`. `handleClose()` clears modal errors and closes the view.
- **Form Handling & Validation:** Uncontrolled fields, native required/email checks, `preventDefault()` and `new FormData(e.currentTarget)`. `handleLogin()` reads `email` and `password`, awaits context login, shows success toast and closes; catch resolves error, finally clears submitting. Backend remains authoritative for validation.
- **Execution path:** `openLogin()` → `LoginView` submit → `handleLogin()` → `AuthProvider.login()` → `authApi.login()` → Axios → `applySession()` → toast/close. No forced navigation in shared handler.

## 8. UI States, Error Handling & Resilience
| State | Trigger | UI Behavior |
| :--- | :--- | :--- |
| Idle / empty | Login view opened | Form available; native validation for empty fields |
| Loading | Submission starts | Clear previous error; disabled submit; “Signing in…” |
| Success | Login promise resolves | Persist session, update context, toast, close |
| Error (400 / 5xx / network) | API rejects | `apiErrorMessage()`; inline error and error toast; retry available |
| Unauthorized (401) | Invalid credentials | Generic incorrect-email/password message; auth endpoint excluded from automatic refresh by default |
| Forbidden (403) | Unexpected rejection | General error mapping; no login-specific role redirect |

`apiErrorMessage` prefers field errors where available. `handleLogin` also normalizes credential-related messages regardless of the HTTP status. No automatic retry for invalid login.

## 9. Security, Accessibility & Performance
- **Auth & Route Protection:** Login is public; protected routes and server-side authorization remain outside the modal. Browser-managed HttpOnly refresh cookie is used; access token is readable by JavaScript in localStorage. Shared client may attach existing bearer token; login itself does not require one.
- **XSS / Untrusted Content:** Reviewed login rendering uses React text/attributes, not raw HTML injection. Never log credentials or tokens from form/API responses.
- **Accessibility (a11y):** `role="dialog"`, `aria-modal`, `aria-labelledby`, initial focus, Tab/Shift+Tab trap, Escape dismissal, focus restoration and visibility button ARIA attributes. Login input labels lack explicit `htmlFor`/`id` association; contrast not measured.
- **Performance:** Shared modal, provider and client avoid duplicated implementation; no login-specific performance measurements available.

## 10. Dependencies
- **Shared Internal Modules:** Auth and modal contexts, toast context, auth API, Axios client, storage, page/layout entry points and modal CSS. `GoogleButton` is rendered by the shared view but its authentication flow is excluded.
- **Third-Party Packages:** React, Axios; React Router at application composition level. Native HTML validation rather than external form library.

## 11. Known Limitations, Trade-offs & Technical Debt
- Remember me checkbox has no session-state binding or submitted name; it is not a functional persistence preference.
- LocalStorage makes rehydration straightforward but exposes access token to successful script injection. Refresh cookie migration reduces refresh-token persistence in JS-accessible storage; response still includes token for compatibility (PR #26).
- Login labels need explicit association; review modal dismissal/view switching while submission is pending (no cancellation implemented in `handleLogin`).
- Session storage writes can fail; `setSession` does not catch every localStorage write, so client-side failure after backend success is possible. No dedicated recovery path identified here.

## 12. Local Testing & Verification
- **Test Files:** `frontend/src/lib/apiClient.test.js` covers credential endpoints skipping refresh, error mapping and network handling. `frontend/src/context/AuthProvider.test.jsx` covers user state/storage updates, not a complete login happy path. `frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx` covers `AuthModal` `LoginView` 401 error rendering and state reset on close; it also tests view switching, focus trapping and focus restoration. No standalone `AuthModal.test.jsx` suite exists.
- **Run Commands:**
  ```bash
  cd frontend
  npm ci
  npm test -- src/lib/apiClient.test.js src/context/AuthProvider.test.jsx src/pages/OwnerRegister/OwnerRegister.test.jsx
  npm run lint
  npm run build
  ```
- **Mocking Notes:** Vitest/jsdom and mocked API/client behavior support isolated verification. Extend modal coverage for successful submit, disabled button and password visibility; functional cases TC-01–TC-06 provide traceability.
- **Verification:** Static review only; tests, build, lint and browser checks not executed.
