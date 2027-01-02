# Backend Technical Document: Session Management, Page Access and Logout

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | `com.theadbasket.backend.auth`, `security` and `config` |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-01 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Session management, page access and logout](../functional/session-management-and-logout.md) |
| Linked Frontend Technical Doc | [Route guards and request replay](../frontend/session-management-frontend.md) |
| Related ADRs / PRs | [#26 · Refresh cookie](../prs/PR-26-httponly-cookie-auth.md) · [#25 · Token cleanup](../prs/PR-25-refresh-token-cleanup.md) |

## 2. Purpose & Ownership Boundaries

[Password login](auth-login.md) and [Google sign-in](google-sign-in-backend.md) issue the same AdBasket credentials. Spring Security authenticates protected requests with a signed access token. The auth service manages longer-lived, revocable refresh records. The client decides when to retry a request or redirect a visitor.

## 3. Architecture & Component Interaction

```mermaid
sequenceDiagram
    participant C as Client
    participant A as AuthController
    participant S as AuthService
    participant R as RefreshTokenService
    C->>A: POST /api/auth/refresh
    A->>S: refresh with resolved token
    S->>R: verify
    alt Unknown, revoked or expired
        R-->>S: TokenRefreshException
        Note over A,S: Exception handler clears the cookie
        A-->>C: 401 with error code
    else Valid record
        R-->>S: Refresh record and linked user
        S->>R: Revoke presented token
        alt Account disabled
            Note over A,S: Revocation commits on this exception
            A-->>C: 401 ACCOUNT_DISABLED and deletion cookie
        else Account enabled
            S->>S: Generate access JWT
            S->>R: Create replacement refresh record
            S-->>A: AuthResponse
            A-->>C: 200 and replacement cookie
        end
    end
```

Missing credentials fail in the controller before the service call. The diagram shows requests with a resolved token. [GlobalExceptionHandler](../../backend/src/main/java/com/theadbasket/backend/common/web/GlobalExceptionHandler.java) produces the error responses.

## 4. Key Classes & Responsibilities

| Source | Responsibility | Key methods |
| --- | --- | --- |
| [AuthController](../../backend/src/main/java/com/theadbasket/backend/auth/AuthController.java) | Bind optional cookie and body, return HTTP responses | `refresh`, `resolveToken`, `logout`, `me` |
| [AuthService](../../backend/src/main/java/com/theadbasket/backend/auth/AuthService.java) | Coordinate rotation, revocation and profile lookup | `refresh`, `issueTokensFor`, `logout`, `currentUser` |
| [JwtService](../../backend/src/main/java/com/theadbasket/backend/security/JwtService.java) and [JwtAuthenticationFilter](../../backend/src/main/java/com/theadbasket/backend/security/JwtAuthenticationFilter.java) | Sign and validate JWTs, construct a principal from claims | `generateAccessToken`, `isValid`, `toPrincipal` |
| [RefreshTokenService](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshTokenService.java) and [RefreshTokenRepository](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshTokenRepository.java) | Look up a token and manage its persistent state | `verify`, `revoke`, `create`, `revokeAllForUser` |
| [AuthCookieService](../../backend/src/main/java/com/theadbasket/backend/auth/AuthCookieService.java) | Apply matching cookie attributes on issue and removal | `createRefreshTokenCookie`, `createDeletionCookie` |

## 5. Configuration, Environment Variables & Constants

| Property | Base value | Effect |
| --- | --- | --- |
| `app.jwt.access-token-expiration` | `15m` | JWT lifetime. The response expresses it as 900 seconds. |
| `app.jwt.refresh-token-expiration` | `7d` | Lifetime of each new refresh record and cookie. |
| `app.cookie.name`, `app.cookie.path` | `refreshToken`, `/api/auth` | Cookie name and path used for issue and deletion. |
| `app.cookie.same-site`, `app.cookie.secure` | `Strict`, `COOKIE_SECURE` defaults to false | Staging and production set Secure to true. The cookie service always sets HttpOnly. |
| `app.jwt.secret` | `JWT_SECRET` override | Signing and verification key. Keep the value outside documentation. |

See [base configuration](../../backend/src/main/resources/application.yml), [staging](../../backend/src/main/resources/application-staging.yml) and [production](../../backend/src/main/resources/application-prod.yml).

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

None of these routes takes path or query parameters. Both POST handlers prefer a nonblank cookie over the optional [RefreshRequest](../../backend/src/main/java/com/theadbasket/backend/auth/dto/RefreshRequest.java) body. An invalid nonblank cookie is still selected.

#### `GET /api/auth/me`

Requires an authenticated principal. The read-only service loads the user by principal ID and returns **200** with [UserResponse](../../backend/src/main/java/com/theadbasket/backend/auth/dto/UserResponse.java), shown as the nested `user` object below. This endpoint returns the object directly and issues no tokens. An unauthenticated request receives **401**. A missing user row after authentication yields **404 ACCOUNT_NOT_FOUND**.

#### `POST /api/auth/refresh`

No access JWT is required. The browser normally sends the cookie with `{}`. Without a usable cookie, a legacy client can supply the following body.

```json
{"refreshToken":"<opaque refresh token>"}
```

**200** returns a replacement cookie and [AuthResponse](../../backend/src/main/java/com/theadbasket/backend/auth/dto/AuthResponse.java). The following example uses illustrative user data and redacted credentials.

```json
{
  "accessToken": "<new access JWT>",
  "refreshToken": "<new refresh token>",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": 42, "firstName": "Asha", "lastName": "Rao",
    "email": "asha@example.com", "phone": null, "role": "MEMBER",
    "onboarded": false, "hasPassword": false,
    "authProvider": "GOOGLE", "emailVerified": true
  },
  "initialListingId": null
}
```

Refresh calls `issueTokensFor(user)` without an initial listing. Token errors return **401** and a deletion cookie as described in Section 10.

#### `POST /api/auth/logout`

No access JWT is required. The same cookie and optional body formats apply. When a matching record exists, the service marks it revoked. Missing, blank or unknown tokens still yield **204 No Content** with an empty cookie and `Max-Age=0` on the normal path.

### 6.2 Internal Service Contracts / Events *(If Applicable)*

`AuthService.refresh` uses `@Transactional(noRollbackFor = TokenRefreshException.class)`. It verifies the token, revokes it and then checks `user.isEnabled()`. A disabled account therefore loses that token even though renewal fails. [Password reset](../../backend/src/main/java/com/theadbasket/backend/auth/PasswordResetService.java) and [owner promotion](../../backend/src/main/java/com/theadbasket/backend/registration/OwnerRegistrationService.java) call `revokeAllForUser`. Ordinary logout targets only the presented record.

## 7. Data Model & Persistence

[RefreshToken](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshToken.java) maps to `refresh_tokens`. Each row has an ID, a unique UUID string in `token`, a `user_id` foreign key, `expiry_ts`, `is_revoked` and `created_ts`. Rotation updates the old row and inserts another. A user deletion cascades to token rows.

[V1](../../backend/src/main/resources/db/migration/V1__init.sql) defines the table and user index. [V3](../../backend/src/main/resources/db/migration/V3__normalize_schema.sql) renames lifecycle columns. [V4](../../backend/src/main/resources/db/migration/V4__index_refresh_tokens_created_ts.sql) indexes creation time for cleanup. Token validity is checked during verification, independently of scheduled cleanup.

## 8. State & Lifecycle Management

```mermaid
stateDiagram-v2
    [*] --> Active
    Active --> Expired: Expiry time passes
    Active --> Revoked: Rotation or explicit revocation
    Expired --> Revoked: Explicit revocation
```

The diagram tracks one refresh record. Successful rotation creates a separate active record. Expiry is computed from time. If both conditions apply, verification checks revocation first.

## 9. Security, Authorization & Validation

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) runs a stateless filter chain. Refresh and logout are public. `/api/auth/me` requires authentication. Owner, advertiser, agency and admin API namespaces require their respective roles. [AuthenticatedUser](../../backend/src/main/java/com/theadbasket/backend/security/AuthenticatedUser.java) builds the authority from the signed role claim. The filter itself performs no user lookup.

`RefreshRequest.refreshToken` has `@NotBlank`, but the optional bodies here have no `@Valid`. Controller checks determine missing-token behavior. A blank body token without a cookie fails refresh and permits logout.

## 10. Error Handling & Observability

| Condition | HTTP and code | Result |
| --- | --- | --- |
| Missing or invalid bearer on a protected request | 401 `AUTHENTICATION_REQUIRED` | [RestAuthenticationEntryPoint](../../backend/src/main/java/com/theadbasket/backend/security/RestAuthenticationEntryPoint.java) writes JSON. |
| Missing or unknown refresh token | 401 `TOKEN_INVALID` | No new credentials. Expire cookie. |
| Previously revoked token | 401 `TOKEN_REVOKED` | Expire cookie. |
| Expired, unrevoked token | 401 `TOKEN_EXPIRED` | Expire cookie. |
| Disabled user at refresh | 401 `ACCOUNT_DISABLED` | Commit revocation and expire cookie. |
| Authenticated user missing from `/me` lookup | 404 `ACCOUNT_NOT_FOUND` | Return the resource error. |
| Deleted account during owner onboarding | 401 `SESSION_INVALID` | Separate onboarding error. Client skips renewal. |

The refresh exception handler logs the request URI and error code and returns [ApiError](../../backend/src/main/java/com/theadbasket/backend/common/web/ApiError.java) with timestamp, status, error, code in `errorCode`, message and path. Keep tokens and cookie values out of logs and review evidence.

## 11. Dependencies

Spring Web, Spring Security, JJWT, Spring Data JPA, Flyway and the user store. Refresh reads the current linked user and issues credentials from that record.

## 12. Known Limitations, Trade-offs & Technical Debt

- Revoking a refresh record does not invalidate an already issued JWT. The filter validates the signed claims until expiry. Individual services can still apply account checks.
- The JSON response includes the refresh value alongside the HttpOnly cookie. The current web client discards the body value after processing.
- Sequential reuse is covered by integration tests. The lookup and update do not establish a guarantee for simultaneous requests from independent clients.

## 13. Local Testing & Verification

| Existing suite | Coverage relevant to this flow |
| --- | --- |
| [AuthFlowIntegrationTest](../../backend/src/test/java/com/theadbasket/backend/auth/AuthFlowIntegrationTest.java) | Authenticated and anonymous `/me`, cookie rotation, old-token rejection, body fallback, missing refresh token and cookie logout. |
| [AuthCookieServiceTest](../../backend/src/test/java/com/theadbasket/backend/auth/AuthCookieServiceTest.java) | Cookie attributes, optional domain and deletion. |
| [RegistrationFlowIntegrationTest](../../backend/src/test/java/com/theadbasket/backend/registration/RegistrationFlowIntegrationTest.java) | Owner promotion and token replacement, deleted user during onboarding, disabled-account refresh and committed revocation. |
| [PasswordResetServiceTest](../../backend/src/test/java/com/theadbasket/backend/auth/PasswordResetServiceTest.java) | Successful reset requests revocation of existing refresh sessions. |

Run from the repository root with Java 25 and Maven.

```bash
cd backend
mvn test "-Dtest=AuthFlowIntegrationTest,AuthCookieServiceTest,RegistrationFlowIntegrationTest,PasswordResetServiceTest"
```

The table describes source assertions. It does not record a test run. For manual checks, compare response status, error code, cookie attributes and the revocation flag using a test account.
