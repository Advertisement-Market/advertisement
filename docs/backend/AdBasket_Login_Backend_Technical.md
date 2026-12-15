# Backend Technical Document: Email and Password Login

> **Scope:** Local credential authentication in `com.theadbasket.backend.auth` and initial token issuance.

## 1. Document Metadata & Source Map
| Field | Value |
| :--- | :--- |
| Module / Package | `backend/src/main/java/com/theadbasket/backend/auth` |
| Owner | Unassigned; team to confirm |
| Status | `Draft` |
| Last Verified | 2026-12-14 (static archive review; commit SHA unavailable) |
| Linked Functional Doc | [Login — Functional Documentation](../functional/AdBasket_Login_Functional.md) |
| Related ADRs / PRs | [#11](../prs/PR-11-database-schema-normalization.md), [#12](../prs/PR-12-config-driven-hotreload.md), [#15](../prs/PR-15-centralize-error-messages.md), [#25](../prs/PR-25-refresh-token-cleanup.md), [#26](../prs/PR-26-httponly-cookie-auth.md), [#81](../prs/PR-81-living-doc-templates.md) |

## 2. Purpose & Ownership Boundaries
- **Owns:** Local login endpoint, provider-policy check, coordination of credential verification, initial access/refresh token issuance and response/cookie construction.
- **Does NOT Own:** User account lifecycle or role onboarding, frontend session storage, password reset, Google identity verification or subsequent refresh/logout flow. Credential verification delegates to Spring Security; account persistence belongs to `user`.

## 3. Architecture & Component Interaction
```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant C as AuthController
    participant S as AuthService
    participant A as AuthenticationManager
    participant U as CustomUserDetailsService / UserRepository
    participant J as JwtService
    participant R as RefreshTokenService / Repository
    database DB as Database
    Client->>C: POST /api/auth/login
    Note over C: Bean validation before method body
    C->>S: login(request)
    S->>S: Check LOCAL provider policy
    S->>A: authenticate(email, password)
    A->>U: loadUserByUsername(email)
    U->>DB: Lookup account
    DB-->>U: User
    U-->>A: SecurityUser
    A->>A: BCrypt and enabled-account checks
    A-->>S: Authenticated
    S->>U: findByEmailIgnoreCase(email)
    U->>DB: Retrieve domain user
    DB-->>S: User via repository
    S->>J: generateAccessToken(user)
    J-->>S: Signed JWT
    S->>R: create(user)
    R->>DB: Insert refresh token
    R-->>S: RefreshToken
    S-->>C: AuthResponse
    C->>C: AuthCookieService.createRefreshTokenCookie
    C-->>Client: 200 + JSON + Set-Cookie
```

Rejected provider policy or failed authentication exits before token issuance. Exceptions are mapped centrally.

## 4. Key Classes & Responsibilities
Paths relative to `backend/src/main/java/com/theadbasket/backend/`.

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| :--- | :--- | :--- | :--- |
| `auth/AuthController` | Web | Request binding, response and cookie | `login(LoginRequest)` |
| `auth/AuthService` | Service | Policy, credential authentication, token coordination | `login`, `issueTokensFor` |
| `auth/dto/LoginRequest`, `AuthResponse`, `UserResponse` | DTO | Validated input and public output | `AuthResponse.bearer`, `UserResponse.from` |
| `config/AuthProviderPolicyProperties` | Configuration | Enabled auth providers | `isEnabled(LOCAL)`; refresh scope |
| `config/SecurityConfig` | Security | Public paths, stateless policy, encoder and manager beans | `passwordEncoder`, `authenticationManager` |
| `security/CustomUserDetailsService`, `SecurityUser` | Security adapter | Load account and adapt it to `UserDetails` | `loadUserByUsername`, `isEnabled`, `getAuthorities` |
| `user/User`, `UserRepository` | Persistence | Account credentials, status and role | `findByEmailIgnoreCase` |
| `security/JwtService` | Security | Signed JWT with email, user ID, role and expiry | `generateAccessToken` |
| `auth/RefreshTokenService`, `RefreshTokenRepository`, `RefreshToken` | Persistence/service | Create and persist opaque session credential | `create`, `save` |
| `auth/AuthCookieService` | HTTP | Build refresh cookie | `createRefreshTokenCookie` |
| `common/web/GlobalExceptionHandler` | Web | Map exceptions to `ApiError` | Validation, unauthorized, bad request handlers |

## 5. Configuration, Environment Variables & Constants
| Name / Property | Type | Default | Source | Purpose & Impact |
| :--- | :--- | :--- | :--- | :--- |
| `app.auth-providers.enabled` | list | LOCAL, GOOGLE | `backend/config/feature-policy.yml`, `application.yml` fallback | LOCAL must be present; external policy hot-reloadable |
| `app.jwt.secret` / `JWT_SECRET` | string | Development fallback; override in production | `application.yml`, `JwtProperties` | Signs JWT; secret value intentionally omitted |
| `app.jwt.access-token-expiration` | duration | 15m | `application.yml` | JWT validity |
| `app.jwt.refresh-token-expiration` | duration | 7d | `application.yml` | Token and cookie lifetime |
| `app.cookie.name` | string | `refreshToken` | `application.yml` | Cookie identifier |
| `app.cookie.secure` / `COOKIE_SECURE` | boolean | false base; true staging/prod | profile YAML | HTTPS-only transmission when enabled |
| `app.cookie.same-site` | string | Strict | `application.yml` | Cross-site cookie policy |
| `app.cookie.path` | string | `/api/auth` | `application.yml` | Cookie path scope |
| `app.cookie.domain` | string | unset | `AuthCookieProperties` | Optional cookie domain |

Password length settings apply to new/updated passwords, not credential matching in this endpoint.

## 6. Public Contracts & Interfaces
### 6.1 REST Endpoints
#### `POST /api/auth/login`
- **Purpose:** Authenticate existing local credentials and establish a session.
- **Auth & Roles:** Public (`PUBLIC_PATHS` in `SecurityConfig`); no role restriction for login. Existing role is carried in JWT.
- **Path / Query Params:** None.
- **Request Body (`LoginRequest`):** Both strings required and nonblank; email must satisfy `@Email`.
  ```json
  {"email":"owner@example.com","password":"example-password"}
  ```
- **Success Response (`200 OK` — `AuthResponse`):** Illustrative values; tokens redacted. `expiresIn` is seconds; `initialListingId` is null on login.
  ```json
  {
    "accessToken":"<signed JWT>",
    "refreshToken":"<opaque token>",
    "tokenType":"Bearer",
    "expiresIn":900,
    "user":{
      "id":101,"firstName":"Example","lastName":null,
      "email":"owner@example.com","phone":null,"role":"OWNER",
      "onboarded":true,"hasPassword":true,"authProvider":"LOCAL",
      "emailVerified":false
    },
    "initialListingId":null
  }
  ```
- **Response Header:** `Set-Cookie: refreshToken=<opaque token>; Path=/api/auth; Max-Age=604800; HttpOnly; SameSite=Strict` (default durations; Secure/domain depend on deployment).
- **Error Responses:** 400 `VALIDATION_FAILED` or `LOCAL_SIGNIN_UNAVAILABLE`; 401 `INVALID_CREDENTIALS` for authentication rejection; unexpected server failure may return 500. `ApiError` includes timestamp, status, error, errorCode, message, path and optional fieldErrors.

### 6.2 Internal Service Contracts / Events *(If Applicable)*
- `AuthService.login(LoginRequest) -> AuthResponse`; `issueTokensFor(User)` delegates to overload with nullable listing ID, shared with other auth flows.
- `JwtService.generateAccessToken(User) -> String`; `RefreshTokenService.create(User) -> RefreshToken`; `AuthCookieService.createRefreshTokenCookie(String) -> ResponseCookie`.
- No external call or login-specific scheduled job in this path. Refresh-token retention cleanup exists separately (PR #25).

## 7. Data Model & Persistence
- **Tables Owned:** `refresh_tokens` (auth); `users` read from user module. Successful login queries account twice and inserts one refresh token; it does not change user role or create inventory.
- **Flyway Migrations:** `V1__init.sql`, `V3__normalize_schema.sql`, `V4__index_refresh_tokens_created_ts.sql` under `backend/src/main/resources/db/migration/`.
- **Key Columns, Constraints & Indexes:**
  - `users`: BIGINT identity PK; unique email; nullable password hash (`password`), role, `is_enabled`, `auth_provider`, `is_email_verified`. `findByEmailIgnoreCase` performs case-insensitive lookup; SQL unique constraint is on email.
  - `refresh_tokens`: BIGINT identity PK, `user_id` FK to users with delete cascade, unique `token`, `expiry_ts`, `is_revoked`, `created_ts`. User and created timestamp indexes support account lookup and cleanup. One user can have multiple tokens.
- **Caching / TTL:** No login-specific application cache identified. Access JWT expires by configured duration; refresh record has expiry timestamp; physical cleanup is separate from expiry.

## 8. State & Lifecycle Management
```mermaid
stateDiagram-v2
    [*] --> Issued: successful login
    Issued --> Expired: expiry timestamp reached
    Issued --> Revoked: revocation outside login
```

States are conceptual, derived from `expiry_ts` and `is_revoked`, not a persisted enum. JWT issuance does not modify account lifecycle.
- **Transaction Boundaries:** `AuthService.login()` and `RefreshTokenService.create()` use `@Transactional`; default propagation joins the login transaction. Cookie creation happens in controller after service returns.
- **Concurrency & Idempotency:** No login idempotency key or single-session restriction in reviewed path. Multiple successful requests can create multiple refresh tokens; unique token constraint protects token identity. UI button disabling is not server-side concurrency control.

## 9. Security, Authorization & Validation
- **Authentication:** Spring Security manager delegates user retrieval and BCrypt comparison; `SecurityUser.isEnabled()` checks account state. Other account/credential expiration and locking methods return true. No explicit email-verification gate in local login method.
- **Authorization:** Public endpoint; existing account role becomes JWT claim and `ROLE_` authority. Subsequent protected APIs enforce their own permissions. Stateless session policy; CSRF disabled in security configuration.
- **Input Validation:** `@Valid`, `@NotBlank` and `@Email`. Provider availability checked before credentials. Authentication exceptions normalized to generic credentials error.
- **Sensitive Data / PII:** Password hash excluded via `UserResponse`. Refresh cookie HttpOnly; response body still includes refresh token as compatibility contract (PR #26). Raw refresh token persisted; failed login logs email, successful login logs user ID/role. No password/token values in reviewed explicit login log statements.

## 10. Error Handling & Observability
- **Custom Exceptions:** `BadRequestException(LOCAL_SIGNIN_UNAVAILABLE)` → 400; `InvalidCredentialsException` → 401; `MethodArgumentNotValidException` → 400 with fieldErrors. `GlobalExceptionHandler` resolves centralized error messages.
- **Logging:** `AuthService.login()` records WARN for failed authentication and INFO for successful credential authentication before token issuance; latter does not prove the whole response completed. Handler logs application error codes and validation details.
- **Metrics / Health Checks:** No login-specific counters or latency timers identified in reviewed path; global Actuator facilities are outside this feature scope.

## 11. Dependencies
- **Internal Modules:** `config`, `security`, `user`, `common.error`, `common.exception`, `common.web`, auth DTOs and refresh persistence.
- **External Services / Libraries:** Spring Boot MVC, Security, Data JPA, Bean Validation, JJWT, BCrypt encoder and database. Local login requires no Google or SMTP request.

## 12. Known Limitations, Trade-offs & Technical Debt
- Account lookup occurs twice: during Spring Security authentication and explicitly for domain token issuance. Review whether authenticated principal can be reused without changing semantics.
- Dual refresh output is intentional backward compatibility per PR #26; assess eventual removal after client migration. Raw refresh tokens are persisted; consider hashed storage in a separate security review.
- Failed-login email logging contains PII; review access/retention and masking policy. No explicit login rate limiter or account lockout in inspected login path; deployment-level controls not verified.
- Stateless JWTs and separate refresh records simplify API authentication but existing access-token invalidation is not handled by this login endpoint.

## 13. Local Testing & Verification
- **Test Suites:** `backend/src/test/java/com/theadbasket/backend/auth/`:
  - `AuthServiceTest`: `login_whenLocalProviderDisabled_throwsBadRequestException`, `login_whenLocalProviderEnabled_authenticatesAndReturnsTokens`.
  - `AuthFlowIntegrationTest`: `register_then_login_then_me`, `login_wrongPassword_returns401`.
  - `AuthCookieServiceTest`: `createRefreshTokenCookie_setsConfiguredAttributes`, `createRefreshTokenCookie_withDomainAndSecure`.
- **Run Command:**
  ```bash
  cd backend
  mvn test -Dtest=AuthServiceTest,AuthFlowIntegrationTest,AuthCookieServiceTest
  ```
  Maven wrapper not present in supplied archive; installed Maven used as documented in backend README.
- **Test Setup Notes:** Mockito service tests; MockMvc integration with test profile, H2 PostgreSQL mode and Flyway. Verify missing/malformed input and disabled-account scenarios in addition to existing tests (functional TC-02/TC-03).
- **Verification:** Source/test inspection only. No application execution, database migration execution or test results claimed.
