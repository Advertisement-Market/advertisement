# Frontend Technical Document: Forgot Password and Password Reset

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | `frontend/src/features/auth/AuthModal` |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2026-12-27 (static source review) |
| Source revision | `e580e88` |
| Linked Functional Doc | [forgot-password-and-reset.md](../functional/forgot-password-and-reset.md) |
| Linked Backend Technical Doc | [password-reset-backend.md](../backend/password-reset-backend.md) |
| Related PRs / ADRs | [#80 · Password reset](../prs/PR-80-password-reset-otp.md), [#79 · Email delivery](../prs/PR-79-smtp-email-support.md) |

## 2. Purpose & Ownership Boundaries

The sign-in dialog collects an email, a recovery code and a replacement password. It calls two public APIs and returns the user to login. The server decides account eligibility, delivers mail and changes credentials. A reset response carries no session for `AuthProvider` to apply.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page component | Auth / role guard | Description |
| --- | --- | --- | --- |
| Current page, `view='forgot'` | `ForgotView` | Public | Request a code from **Forgot password?** |
| Current page, `view='reset'` | `ResetView` | Public | Submit the code and replacement password together |

[AuthModalProvider.jsx](../../frontend/src/context/AuthModalProvider.jsx) changes the active view without navigating to a separate URL.

### 3.2 Component Hierarchy

```mermaid
graph TD
    A["AuthModalProvider"] --> B["AuthModal"]
    B --> C["LoginView"]
    B --> D["ForgotView"]
    B --> E["ResetView"]
    D --> F["ErrorAlert"]
    E --> F
    E --> G["PasswordInput"]
```

## 4. Key Components, Hooks & Utilities

| File / symbol | Type | Responsibility | Key props / parameters |
| --- | --- | --- | --- |
| [AuthModal.jsx](../../frontend/src/features/auth/AuthModal/AuthModal.jsx) · `LoginView` | Component | Open the email step | `onForgot` |
| `ForgotView`, `handleForgot` | Form and handler | Trim the email, request mail and advance unless the API returns 400 | `FormData`, `email` |
| `ResetView`, `handleReset` | Form and handler | Submit credentials, display feedback and switch to login on success | `email`, `notice`, `otp`, `newPassword` |
| [authApi.js](../../frontend/src/features/auth/authApi.js) | API adapter | POST the JSON and unwrap response data | `forgotPassword`, `resetPassword` |
| [apiClient.js](../../frontend/src/lib/apiClient.js) | Transport and utility | Skip automatic token refresh on these calls and select an error message | `apiErrorMessage(error)` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | String | Empty | [config.js](../../frontend/src/lib/config.js) | Use the current origin unless overridden |
| `import.meta.env.DEV` | Boolean | Vite build mode | `AuthModal.jsx` | Controls the demo notice independently of the server's mail setting |
| `DEMO_RESET_CODE` | String | Local demo constant | `AuthModal.jsx` | Development hint only. The server owns the accepted value. |
| `maxLength`, `minLength` | Integers | 6 for code, 8 for password minimum | `ResetView` | Browser constraints. Server policy can differ. |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

Both forms receive `headingId`, `onBack`, `onSubmit`, `submitClass`, `submitting` and `error`. The submit callback receives `new FormData(e.currentTarget)`. The reset view also receives the saved email and optional notice. `AuthModalContext` holds the view. The shared toast context reports reset success or failure.

### 6.2 API Endpoints Consumed

| Endpoint | Client function | Purpose | Request / response |
| --- | --- | --- | --- |
| `POST /api/auth/forgot-password` | `authApi.forgotPassword(email)` | Start recovery | JSON `{ email }`. 204 with no response body. |
| `POST /api/auth/reset-password` | `authApi.resetPassword(email, otp, newPassword)` | Replace password | JSON `{ email, otp, newPassword }`. 204 with no response body. |

## 7. State Management, Data Flow & Form Validation

1. **Login to forgot.** `handleSwitch('forgot')` clears previous errors. The required email input uses browser email validation.
2. **Forgot to reset.** `handleForgot` trims the email. An HTTP 400 stays on the first form. Otherwise the handler stores `resetEmail` and calls `setView('reset')`, including after a network failure.
3. **Reset submission.** When `resetEmail` is empty, `ResetView` renders a required email input. The code is a string matching `[0-9]{6}` so leading zeros survive. The handler trims the code and passes the password unchanged.
4. **Success.** The handler shows a confirmation, clears `resetEmail` and sets the view to `login`. It neither writes session storage nor calls `applySession`.

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI behavior |
| --- | --- | --- |
| Pending | First or second request in flight | Disable submit and show **Sending…** or **Resetting…** |
| Email validation error | Initial POST returns 400 | Set `resetError`, clear submitting state and stay on `ForgotView` |
| Delivery uncertain | Initial network error, 5xx or accepted request | Continue to code entry. Do not infer that mail arrived. |
| Reset error | Second POST rejects | Preserve the reset view and show an inline alert and toast. `apiErrorMessage` prefers the first field error over the general message. |
| Back / close | User leaves the form | Back returns to login. Closing hides the modal. Both clear errors. Only success explicitly clears `resetEmail` in these handlers. |

## 9. Security, Accessibility & Performance

The OTP and new password are read from the form at submission. Keep both out of logs, analytics and browser storage. The dialog handles Escape, Tab and focus restoration. The code input uses a numeric keyboard hint and `autocomplete="one-time-code"`. The password control supports visibility toggling and `autocomplete="new-password"`. No polling or per-keystroke API requests are needed.

## 10. Dependencies

React, browser FormData, Axios, [AuthModalContext](../../frontend/src/context/AuthModalContext.js), the shared toast provider and the two authentication endpoints.

## 11. Known Limitations, Trade-offs & Technical Debt

- The development notice cannot detect whether SMTP is enabled or whether the backend code configuration changed.
- The first handler treats transport failures like accepted requests. A user can reach the second form without a successful first request.
- The browser's eight-character minimum is fixed. Backend validation remains authoritative. There is no separate resend action in the reset form.

## 12. Local Testing & Verification

The reviewed frontend tests cover shared behavior. No direct test of both recovery forms was found.

| Existing suite | Relevant coverage |
| --- | --- |
| [apiClient.test.js](../../frontend/src/lib/apiClient.test.js) | Field error priority, network messages and default refresh exclusions |
| [OwnerRegister.test.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx) | Embedded `AuthModal` login 401 alert, focus handling and close/reopen behavior. These assertions concern login. |

From the repository root, with dependencies installed, run the adjacent suites and build.

```bash
cd frontend
npm test -- src/lib/apiClient.test.js src/pages/OwnerRegister/OwnerRegister.test.jsx
npm run lint
npm run build
```

**Suggested component checks.** Mock the two `authApi` methods and render the modal with its providers. Verify that a first-step 400 stays on email, a network rejection advances, a rejected reset retains the form and a successful reset returns to login without creating a session. Verify the Back action and disabled submit buttons separately.
