# Backend + Frontend Technical Document: OTP-Based Password Reset

- **PR Link / Ticket:** Advertisement-Market/advertisement#80 (closes #76)
- **Author:** @AshuLaley
- **Date:** 2026-12-05
- **Module / Package:** `backend/src/main/java/com/theadbasket/backend/auth`, `frontend/src/features/auth`

---

## 1. Overview & Business Requirements

- **Goal:** Give users a self-service way to recover a forgotten password. Before this change the sign-in dialog's "Forgot password?" control was a dead link (`href="#"` with `preventDefault`) and the backend had no reset endpoints at all, so a user who forgot their password had no path back into their account.
- **User Impact:** Any account holder (Advertiser, Billboard Owner, Agency, Admin, or a plain member) with a local password can now reset it from the sign-in dialog: request a one-time code by email, then enter the code with a new password.
- **Functional Requirements:**
  - Requesting a reset for a real account emails a verification code; requesting one for an unknown address does the same thing from the caller's perspective (no account enumeration).
  - Submitting a valid code with a new password updates the password and signs the account out everywhere.
  - A wrong code is rejected with a clear, generic error that does not reveal whether the account exists.
  - The previously inert "Forgot password?" link drives the whole flow.

---

## 2. Technical Architecture & Component Flow

- **Dependency on #77 / PR #79:** This work consumes the `EmailService` abstraction introduced by the transactional-email PR (#79), so it is stacked on `feat/smtp-email-support`. The reset service depends only on the `EmailService` interface, so with mail disabled (dev, CI) the `LoggingEmailService` is used and the flow still runs end to end without any SMTP server.
- **Backend components** (all under `com.theadbasket.backend.auth`):
  - `PasswordResetService` — orchestrates both steps. On request it looks up the account and, only when it exists and is enabled, sends the code through `EmailService`. On completion it verifies the code (constant-time), enforces the password policy, encodes and stores the new password, and revokes the account's refresh tokens via `RefreshTokenService`.
  - `AuthController` — exposes `POST /api/auth/forgot-password` and `POST /api/auth/reset-password`, both returning `204 No Content`.
  - `ForgotPasswordRequest` / `ResetPasswordRequest` — validated request records (email format, 6-digit code pattern, password length bound).
  - `PasswordResetProperties` (`app.auth.password-reset.*`) — holds the interim fixed code.
- **Frontend components** (`frontend/src/features/auth`):
  - `AuthModal` gains two views, `forgot` and `reset`, plus handlers that call the new `authApi.forgotPassword` / `authApi.resetPassword` wrappers. The email step always advances to the code step so the UI cannot be used to tell whether an account exists.
- **High-Level Flow (Mermaid):**
  ```mermaid
  sequenceDiagram
      autonumber
      actor User
      participant UI as AuthModal
      participant API as AuthController
      participant Svc as PasswordResetService
      participant Mail as EmailService
      User->>UI: click "Forgot password?" + enter email
      UI->>API: POST /api/auth/forgot-password
      API->>Svc: requestReset(email)
      alt enabled account exists
          Svc->>Mail: sendHtmlEmail(code)
      else unknown / disabled
          Note over Svc: send nothing
      end
      API-->>UI: 204 (identical either way)
      User->>UI: enter code + new password
      UI->>API: POST /api/auth/reset-password
      API->>Svc: resetPassword(email, code, newPassword)
      Svc->>Svc: verify code, set password, revoke refresh tokens
      API-->>UI: 204 (or 400 RESET_CODE_INVALID)
  ```

---

## 3. API Specification & Contracts

Two new public endpoints, both returning `204 No Content` on success:

- `POST /api/auth/forgot-password` — body `{ "email": "user@example.com" }`. Always `204`, whether or not the email is registered. A code is emailed only when an enabled account exists.
- `POST /api/auth/reset-password` — body `{ "email": "...", "otp": "123456", "newPassword": "..." }`. Returns `204` on success. Returns `400` with error code `RESET_CODE_INVALID` for a wrong code or an account that cannot be reset (the same response for both, to avoid enumeration), and `400 VALIDATION_FAILED` for a malformed payload (non-6-digit code, bad email, over-long password).

Both endpoints are whitelisted in `SecurityConfig` so they are reachable without a token.

---

## 4. Database & Storage Changes

This PR introduces **no** database or storage changes — no Flyway migration, no new tables. The interim flow accepts a fixed code and stores nothing. Per-account code persistence (a reset-token table) arrives with the follow-up work on #76 described in section 8.

---

## 5. Security & Validation

- **No account enumeration:** `forgot-password` always returns `204`; `reset-password` returns the same generic `RESET_CODE_INVALID` for a wrong code and for an unknown or disabled account. The frontend mirrors this by always advancing to the code step.
- **Constant-time code check:** the submitted code is compared with `MessageDigest.isEqual`, so verification time does not leak information. This seam is unchanged when real per-account codes replace the fixed one.
- **Session invalidation:** a successful reset calls `RefreshTokenService.revokeAllForUser`, so any other active sessions are signed out.
- **Password policy:** the new password is validated through the existing `app.auth.*` policy (length bounds) before being BCrypt-encoded.
- **Input validation:** the code must match `^[0-9]{6}$`; the email must be a valid address; the password is length-bounded by bean validation and the policy check.
- **Secrets in logs:** recipient addresses are masked via `EmailService.maskEmail`; the code is never written to logs by the logging mail sink.

---

## 6. Performance, Reliability & Failure Modes

- **Best-effort email:** dispatch goes through `EmailService`, whose SMTP implementation is asynchronous and swallows transport failures, so a slow or unreachable mail host never blocks or fails the request.
- **Fail-safe without SMTP:** because the service depends on the `EmailService` interface, a deployment with mail disabled uses `LoggingEmailService`; the request still returns `204` and the reset can still be completed with the known code.
- **Idempotent request step:** repeated `forgot-password` calls are harmless — each simply (re)sends the current code; nothing is persisted or mutated.
- **Deterministic completion:** `reset-password` runs in a single transaction (set password + revoke tokens), so a failure leaves the account unchanged.

---

## 7. Verification & Testing Evidence

- **Automated tests added:**
  - `PasswordResetServiceTest` — email dispatch only for existing enabled accounts, non-enumerating behaviour for missing and disabled accounts, constant-time code acceptance, delegation to the password policy, and refresh-token revocation on success.
  - `AuthFlowIntegrationTest` (new cases) — full MockMvc flow `forgot` then `reset` then `login` on H2, wrong code returns `400 RESET_CODE_INVALID`, unknown email returns `204`, and malformed payload returns `400` with field errors.
- **Suites:**
  - Backend `mvn -o test` runs green, including the full existing suite alongside the new tests.
  - Frontend `vitest` passes (348 tests), and `eslint` plus `vite build` are clean.
- **Manual check (browser):** the sign-in dialog's "Forgot password?" link opens the request view; submitting an email advances to the code view; entering the code with a new password completes the reset and returns to sign-in.

---

## 8. Interim Behaviour & Follow-Ups (issue #76)

- **Interim code:** until real codes land, every account accepts a single fixed code, `app.auth.password-reset.fixed-code` (`AUTH_PASSWORD_RESET_CODE`, default `123456`). It is never generated per request and never stored. Because email delivery is off in dev and demo builds, the reset view surfaces this code in a clearly-labelled demo note so the flow is usable.
- **Still open on #76** (deferred from the review on that issue): per-account code generation, persistence (a reset-token table and Flyway migration), expiry, single-use enforcement, rate limiting, handling of Google-only accounts, and an end-to-end SMTP integration test. The constant-time verification seam and the `EmailService` dependency are already in place so these are incremental additions rather than a rewrite.

---

## 9. Merge & Rebase Notes

This PR is stacked on #79 (`feat/smtp-email-support`). When #79 merges into `master`, GitHub automatically retargets this PR's base to `master`, at which point the diff shows only the password-reset commits and CI runs (CI is gated on a `master` / `develop` base). No manual rebase is required as long as #79 is merged with a merge or rebase strategy.
