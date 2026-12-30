# Backend Technical Document: Forgot Password and Password Reset

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | `com.theadbasket.backend.auth` and `email` |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2026-12-27 (static source review) |
| Source revision | `e580e88` |
| Linked Functional Doc | [forgot-password-and-reset.md](../functional/forgot-password-and-reset.md) |
| Linked Frontend Technical Doc | [password-reset-frontend.md](../frontend/password-reset-frontend.md) |
| Related PRs / ADRs | [#80 · Password reset](../prs/PR-80-password-reset-otp.md), [#79 · Email delivery](../prs/PR-79-smtp-email-support.md) |

## 2. Purpose & Ownership Boundaries

`PasswordResetService` accepts a recovery request, delegates email delivery and replaces a local password after validation. It revokes existing refresh tokens. The login endpoint handles subsequent authentication. No marketplace profile changes during recovery.

**Interim implementation.** This revision compares against one configured value shared across accounts. It cannot prove mailbox ownership. Per-account challenges, expiry, single use and rate limiting remain follow-up work in [PR #80, §8](../prs/PR-80-password-reset-otp.md). Keep this behavior out of production.

## 3. Architecture & Component Interaction

```mermaid
sequenceDiagram
    participant UI as Dialog
    participant API as AuthController
    participant S as Reset service
    participant DB as Repositories
    participant M as Email service
    UI->>API: Request code
    API->>S: requestReset
    S->>DB: Look up account
    opt Enabled account
        S->>M: Request email
    end
    API-->>UI: 204
    UI->>API: Submit reset
    API->>S: resetPassword
    S->>S: Check code and length
    S->>DB: Find enabled user
    alt Accepted
        S->>DB: Save password hash
        S->>DB: Revoke refresh tokens
        API-->>UI: 204
    else Rejected
        API-->>UI: 400
    end
```

This shows a valid initial request and the main reset branches. Invalid request bodies can fail at the controller. An incorrect code stops processing before account lookup.

## 4. Key Classes & Responsibilities

| Class / interface | Layer | Responsibility | Key method |
| --- | --- | --- | --- |
| [AuthController](../../backend/src/main/java/com/theadbasket/backend/auth/AuthController.java) | Web | Bind validated JSON and return an empty response | `forgotPassword`, `resetPassword` |
| [PasswordResetService](../../backend/src/main/java/com/theadbasket/backend/auth/PasswordResetService.java) | Service | Normalize the address, request mail and update credentials | `requestReset`, `resetPassword` |
| [AuthService](../../backend/src/main/java/com/theadbasket/backend/auth/AuthService.java) | Policy | Apply configured password length | `validateNewPassword` |
| [EmailService](../../backend/src/main/java/com/theadbasket/backend/email/EmailService.java) | Delivery | Choose logging or asynchronous SMTP through configuration | `sendHtmlEmail` |
| [UserRepository](../../backend/src/main/java/com/theadbasket/backend/user/UserRepository.java) | Persistence | Find the account and persist the hash | `findByEmailIgnoreCase`, `save` |
| [RefreshTokenService](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshTokenService.java) | Session | Revoke stored refresh credentials for one user | `revokeAllForUser` |

## 5. Configuration, Environment Variables & Constants

Defaults come from [application.yml](../../backend/src/main/resources/application.yml) and [PasswordResetProperties](../../backend/src/main/java/com/theadbasket/backend/config/PasswordResetProperties.java). Environment-specific overrides can change them.

| Property | Type | Default | Source | Effect |
| --- | --- | --- | --- | --- |
| `app.auth.password-reset.fixed-code` | String | Shared demo setting, value omitted | `AUTH_PASSWORD_RESET_CODE` | Interim comparison value |
| `app.auth.password-min-length`, `password-max-length` | Integer | 8, 72 | `AUTH_PASSWORD_MIN_LENGTH`, `AUTH_PASSWORD_MAX_LENGTH` | Server password bounds. The request DTO also caps length at 72. |
| `app.mail.enabled` | Boolean | false | `MAIL_ENABLED` | Select logging or SMTP |
| `spring.mail.host`, `port` | Host and port | localhost, 1025 | `MAIL_HOST`, `MAIL_PORT` | Mail transport |
| `app.mail.from`, `from-name` | Strings | no-reply@theadbasket.com, The AdBasket | `MAIL_FROM`, `MAIL_FROM_NAME` | Sender identity |
| `app.jwt.access-token-expiration` | Duration | 15m | YAML | Lifetime of an issued access token |

SMTP credentials and transport options use `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_SMTP_AUTH` and `MAIL_SMTP_STARTTLS`. Do not put their deployed values in documentation.

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

Both endpoints are public POSTs with JSON bodies, no path or query parameters and no authentication requirement. Neither issues a new session.

#### `POST /api/auth/forgot-password`

[ForgotPasswordRequest](../../backend/src/main/java/com/theadbasket/backend/auth/dto/ForgotPasswordRequest.java) requires a nonblank valid email of at most 180 characters.

```json
{"email": "member@example.com"}
```

For valid input, the controller returns `204 No Content` for enabled, disabled and missing accounts. Only an enabled account reaches the mail adapter. The response does not confirm inbox delivery. Invalid input returns 400.

#### `POST /api/auth/reset-password`

[ResetPasswordRequest](../../backend/src/main/java/com/theadbasket/backend/auth/dto/ResetPasswordRequest.java) applies the same email constraints. It also requires a string of six numeric digits and a nonblank new password. The values below are redacted placeholders.

```json
{
  "email": "member@example.com",
  "otp": "<six digits>",
  "newPassword": "<redacted>"
}
```

A committed change returns `204 No Content`. Validation and business-rule failures return 400 as described in §10.

### 6.2 Internal Service Contracts / Events

`requestReset` trims and lowercases the email. For an eligible account, it escapes the first name in the HTML greeting and calls `sendHtmlEmail`. [LoggingEmailService](../../backend/src/main/java/com/theadbasket/backend/email/LoggingEmailService.java) records a masked recipient and subject without dispatch. [SmtpEmailService](../../backend/src/main/java/com/theadbasket/backend/email/SmtpEmailService.java) uses `emailTaskExecutor`. It catches delivery failures and logs them. The controller does not wait for inbox delivery.

## 7. Data Model & Persistence

| Record | Mutation on successful reset |
| --- | --- |
| [User](../../backend/src/main/java/com/theadbasket/backend/user/User.java) · `users.password` | Replace the stored hash using the configured BCrypt encoder. Email, role and ID remain unchanged. |
| [RefreshToken](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshToken.java) · `refresh_tokens.is_revoked` | [RefreshTokenRepository](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshTokenRepository.java) updates the user's unrevoked rows through `revokeAllActiveByUserId`. |

The existing identity tables originate in [V1](../../backend/src/main/resources/db/migration/V1__init.sql) with column normalization in [V3](../../backend/src/main/resources/db/migration/V3__normalize_schema.sql). PR #80 adds no reset table or migration. There is no stored challenge, per-request expiry or consumed flag.

## 8. State & Lifecycle Management

`requestReset` is read-only. `resetPassword` runs in a write transaction. It checks the code, applies the length policy, resolves an enabled account, saves the encoded password and revokes refresh tokens. A runtime failure that rolls back this transaction rolls back both writes.

No explicit challenge-consumption lock or idempotency key is present. [JwtAuthenticationFilter](../../backend/src/main/java/com/theadbasket/backend/security/JwtAuthenticationFilter.java) builds the principal from a valid access token. Previously issued access tokens can remain usable until expiry even after refresh revocation.

## 9. Security, Authorization & Validation

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) permits both paths. Bean Validation runs before service processing. The service uses a constant-time comparison and a generic reset error for unavailable accounts and incorrect codes. These measures do not bind the shared code to a recipient. Never log codes, new passwords, reset bodies or token values.

## 10. Error Handling & Observability

[GlobalExceptionHandler](../../backend/src/main/java/com/theadbasket/backend/common/web/GlobalExceptionHandler.java) maps request validation and `BadRequestException` to HTTP 400. Messages come from [messages.properties](../../backend/src/main/resources/messages.properties).

| Error code | Trigger | Result |
| --- | --- | --- |
| `VALIDATION_FAILED` | Bad email, malformed code, blank password or DTO length violation | Field errors returned before a write |
| `RESET_CODE_INVALID` | Code mismatch or unavailable account with otherwise valid input | Same generic message, no password update |
| `PASSWORD_LENGTH` | Password violates configured bounds after the code check | No password update |

A service log indicating dispatch only confirms that the adapter was called. Check the SMTP adapter logs separately. No dedicated recovery metric was identified in this service.

## 11. Dependencies

Spring MVC and Bean Validation handle requests. Spring Security supplies the password encoder. Spring Data JPA manages both writes. JavaMail handles SMTP when enabled.

## 12. Known Limitations, Trade-offs & Technical Debt

The error text mentions expiry although this revision has no expiry check. The service filters on enabled status without an explicit Google-only account policy. Confirm provider requirements before documenting recovery for federated identities. The mock mail tests do not establish end-to-end SMTP delivery.

## 13. Local Testing & Verification

From the repository root with JDK 25 and Maven, run the focused suites.

```bash
cd backend
mvn test -Dtest="PasswordResetServiceTest,AuthFlowIntegrationTest,LoggingEmailServiceTest,SmtpEmailServiceTest"
```

| Test suite | Assertions |
| --- | --- |
| [PasswordResetServiceTest](../../backend/src/test/java/com/theadbasket/backend/auth/PasswordResetServiceTest.java) | Mockito checks eligible delivery, disabled and missing users, encoded password save, refresh revocation call and rejection without writes. |
| [AuthFlowIntegrationTest](../../backend/src/test/java/com/theadbasket/backend/auth/AuthFlowIntegrationTest.java) | MockMvc with the H2 test profile checks old versus new login, incorrect code, unknown-email 204 and malformed input. |
| [LoggingEmailServiceTest](../../backend/src/test/java/com/theadbasket/backend/email/LoggingEmailServiceTest.java) | Disabled adapter completes without a mail sender. |
| [SmtpEmailServiceTest](../../backend/src/test/java/com/theadbasket/backend/email/SmtpEmailServiceTest.java) | Mocked sender checks HTML message headers, masked addresses and handled send failures. |

For additional integration coverage, verify stored refresh-token revocation and rollback on a persistence failure in an isolated test database. These are suggested checks, not recorded results.
