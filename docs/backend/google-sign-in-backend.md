# Backend Technical Document: Google Sign-In and One Tap

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | `com.theadbasket.backend.auth` with `user`, `config` and `security` |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-01 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Google Sign-In and One Tap](../functional/google-sign-in-and-one-tap.md) |
| Linked Frontend Technical Doc | [Google button and prompt handling](../frontend/google-sign-in-frontend.md) |
| Related ADRs / PRs | [#12 · Feature policy](../prs/PR-12-config-driven-hotreload.md) · [#22 · One Tap](../prs/PR-22-google-fedcm-onetap-support.md) · [#26 · Refresh cookie](../prs/PR-26-httponly-cookie-auth.md) |

## 2. Purpose & Ownership Boundaries

The public Google endpoint accepts an ID token from either frontend entry point. It checks the provider response, resolves one AdBasket user and issues an application session. The endpoint receives no signal identifying the button, tab or prompt. The user's stored role governs subsequent access. Business profiles and listings belong to [registration and onboarding](registration-backend.md).

## 3. Architecture & Component Interaction

```mermaid
sequenceDiagram
    autonumber
    participant C as AuthController
    participant S as AuthService
    participant V as GoogleTokenVerifier
    participant G as Google tokeninfo
    participant R as UserRepository
    C->>S: loginWithGoogle(idToken)
    S->>S: Check provider policy
    S->>V: verify(idToken)
    V->>G: Request token information
    G-->>V: Claims
    V->>V: Check subject, email and audience
    V-->>S: GoogleTokenInfo
    S->>R: Find by Google subject
    opt No subject match
        S->>R: Find by email ignoring case
    end
    alt New account and role enabled
        S->>R: Save Google user
    else Matching account without link
        S->>R: Save link on existing user
    else Existing link
        S->>S: Reuse stored user
    end
    S->>S: Issue JWT and persist refresh token
    S-->>C: AuthResponse
    C->>C: Set refresh cookie and return 200
```

The diagram follows accepted requests. Validation, policy and verification failures stop before token issuance. Section 10 lists the HTTP mappings.

## 4. Key Classes & Responsibilities

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| --- | --- | --- | --- |
| [AuthController](../../backend/src/main/java/com/theadbasket/backend/auth/AuthController.java) | Web | Validate JSON, set response cookie and return 200 | `google` |
| [AuthService](../../backend/src/main/java/com/theadbasket/backend/auth/AuthService.java) | Service | Provider policy, account lookup, linking, creation and token issuance | `loginWithGoogle`, `firstNameFrom`, `issueTokensFor` |
| [GoogleTokenVerifier](../../backend/src/main/java/com/theadbasket/backend/auth/GoogleTokenVerifier.java) | External integration | Use Spring RestClient to fetch claims and check audience | `verify` |
| [GoogleTokenInfo](../../backend/src/main/java/com/theadbasket/backend/auth/dto/GoogleTokenInfo.java) | Mapping | Read claims including the legacy verified-email alias | `isEmailVerified` |
| [UserRepository](../../backend/src/main/java/com/theadbasket/backend/user/UserRepository.java) | Persistence | Search by subject, then by normalized email on a miss | `findByGoogleSubjectId`, `findByEmailIgnoreCase` |
| [JwtService](../../backend/src/main/java/com/theadbasket/backend/security/JwtService.java) and [RefreshTokenService](../../backend/src/main/java/com/theadbasket/backend/auth/RefreshTokenService.java) | Session | Sign the application's access token and save a separate refresh record | `generateAccessToken`, `create` |

## 5. Configuration, Environment Variables & Constants

Defaults below come from [application.yml](../../backend/src/main/resources/application.yml) and the checked-in [feature policy](../../backend/config/feature-policy.yml). Deployment overrides can change them.

| Name / Property | Type | Default | Source | Purpose & Impact |
| --- | --- | --- | --- | --- |
| `app.google.client-id` | String | Blank | `GOOGLE_CLIENT_ID` | Required audience. Must match the frontend web client. |
| `app.google.token-info-uri` | URI | `https://oauth2.googleapis.com/tokeninfo` | `GOOGLE_TOKENINFO_URI` | Synchronous Google verification endpoint. |
| `app.auth-providers.enabled` | List | LOCAL, GOOGLE | Feature policy | Google must be enabled even when a client ID is present. |
| `app.auth.default-role` | Role | MEMBER | `AUTH_DEFAULT_ROLE` | Applied only when creating an identity. |
| `app.roles.enabled` | List | MEMBER, ADVERTISER, OWNER, AGENCY | Feature policy | New account creation checks the configured default role. |
| `app.jwt.access-token-expiration`, `app.jwt.refresh-token-expiration` | Durations | 15m, 7d | Application YAML | Application access lifetime and refresh record/cookie lifetime. |

[GoogleProperties](../../backend/src/main/java/com/theadbasket/backend/config/GoogleProperties.java) treats a blank client ID as disabled. Shared signing and cookie settings are documented in [local login](auth-login.md).

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

#### `POST /api/auth/google`

Public in [SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java). No bearer token, path variable or query parameter is required. [GoogleLoginRequest](../../backend/src/main/java/com/theadbasket/backend/auth/dto/GoogleLoginRequest.java) requires a nonblank string.

```json
{"idToken":"<Google ID token>"}
```

**HTTP 200** applies to both new and returning accounts. Example [AuthResponse](../../backend/src/main/java/com/theadbasket/backend/auth/dto/AuthResponse.java) for a new member under the default policy, with illustrative identity and redacted tokens.

```json
{
  "accessToken": "<AdBasket JWT>",
  "refreshToken": "<AdBasket refresh token>",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": 101, "firstName": "Asha", "lastName": null,
    "email": "asha@example.com", "phone": null, "role": "MEMBER",
    "onboarded": false, "hasPassword": false,
    "authProvider": "GOOGLE", "emailVerified": true
  },
  "initialListingId": null
}
```

`expiresIn` is in seconds. [AuthCookieService](../../backend/src/main/java/com/theadbasket/backend/auth/AuthCookieService.java) also sets the HttpOnly `refreshToken` cookie with path `/api/auth`, SameSite Strict and configured lifetime. Secure depends on deployment. [UserResponse](../../backend/src/main/java/com/theadbasket/backend/auth/dto/UserResponse.java) reads the stored provider, which can still be `LOCAL` after linking. See Section 10 for 400 and 401 responses.

### 6.2 Internal Service Contracts / Events *(If Applicable)*

`google(GoogleLoginRequest)` calls `loginWithGoogle(String)`. The verifier calls the configured token information endpoint with the ID token and returns `GoogleTokenInfo`. The service calls `issueTokensFor(User)` without a listing ID. There is no Google-specific event or background job in this path.

## 7. Data Model & Persistence

[User](../../backend/src/main/java/com/theadbasket/backend/user/User.java) maps to `users`. [V1](../../backend/src/main/resources/db/migration/V1__init.sql) defines unique email, a nullable password, an ordinary index on `google_sub` and the refresh-token foreign key. [V3](../../backend/src/main/resources/db/migration/V3__normalize_schema.sql) renames fields including `password`, `is_email_verified` and `expiry_ts`.

| Lookup result | Write to users | Session effect |
| --- | --- | --- |
| Google subject matches | No explicit profile update or email lookup | Existing ID and role |
| Email matches, stored subject is null | Set `google_sub`. Set `is_email_verified` to true only when the claim is true. Preserve password, role and `auth_provider`. | Existing ID and role |
| Neither matches | Check role policy. Store the normalized email, subject, verified flag, GOOGLE provider and default role. Phone and password start null. | New account |
| Email matches a different stored subject | No reassignment or explicit conflict response in this method. See Section 12. | The method proceeds with the existing row. |

New first names use the first nonblank value from given name, full name and the email prefix. Blank family names become null. Each successful exchange inserts a `refresh_tokens` row. The application JWT is signed from the AdBasket user. The verifier reuses a client without caching token verification results.

## 8. State & Lifecycle Management

```mermaid
stateDiagram-v2
    state "Local account" as Local
    state "Linked local account" as Linked
    state "Google account" as GoogleUser
    [*] --> Local : Prior local registration
    [*] --> GoogleUser : New identity
    Local --> Linked : First matching sign-in
    Linked --> Linked : Return with same subject
    GoogleUser --> GoogleUser : Return with same subject
```

These labels describe account relationships, not a persisted state enum. `loginWithGoogle` is transactional and includes the external call. Refresh creation joins that transaction. The controller builds the cookie after the service returns. Concurrent first visits use lookup and save without an explicit row lock or idempotency key. Email uniqueness constrains inserts. Repeated successes can create multiple refresh records.

## 9. Security, Authorization & Validation

The server checks the provider policy before calling the verifier. It delegates credential verification to Google and checks for non-null subject and email plus an exact audience match. The verified-email claim is mapped as a string, accepting `email_verified` and `is_email_verified`. Only a case-insensitive “true” maps to true.

The Google subject identifies an external identity. The application's JWT uses the AdBasket email as its own subject and carries the stored user ID and role. Never copy real credentials, token-bearing URLs or response headers into review evidence.

## 10. Error Handling & Observability

[GlobalExceptionHandler](../../backend/src/main/java/com/theadbasket/backend/common/web/GlobalExceptionHandler.java) returns [ApiError](../../backend/src/main/java/com/theadbasket/backend/common/web/ApiError.java) with a code and [message](../../backend/src/main/resources/messages.properties).

| HTTP | Error code | Trigger |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | Missing or blank `idToken` in a JSON object. Field validation runs before the controller body. |
| 400 | `GOOGLE_SIGNIN_UNAVAILABLE` / `GOOGLE_NOT_CONFIGURED` | Provider disabled / server client ID blank |
| 400 | `REGISTRATION_UNAVAILABLE` | New identity needs a disabled default role |
| 401 | `GOOGLE_VERIFICATION_FAILED` | The external request or response conversion throws a runtime exception. |
| 401 | `GOOGLE_INCOMPLETE_PROFILE` / `GOOGLE_AUDIENCE_MISMATCH` | Missing response, subject or email / unexpected audience |
| 401 | `GOOGLE_CREDENTIAL_MISSING` | Defensive check inside the verifier. Blank public input normally fails validation earlier. |

The service logs user ID and role before issuing tokens. Verifier warnings include verification failures, missing claims and audience mismatch. The outbound request puts the token in a query parameter. Review exception and HTTP log redaction before sharing diagnostic output. No dedicated Google login metric was identified.

## 11. Dependencies

Spring MVC, Bean Validation, Spring transactions, Spring Data JPA, RestClient, Jackson, Google token information, the policy beans and the shared JWT and cookie services. Google verification is a synchronous external dependency for every exchange.

## 12. Known Limitations, Trade-offs & Technical Debt

- Confirm account-linking policy with the maintainers. The method records email verification but does not require a true claim before linking. It also lacks an explicit rejection for an email match with a different stored subject.
- The reviewed Google path does not explicitly check `user.isEnabled()` before issuing tokens. Do not assume the local password provider's account checks run here.
- A verification-service failure and an invalid credential can share the same 401 response. The status alone cannot distinguish an outage from a rejected credential.

## 13. Local Testing & Verification

| Test suite | Assertions present |
| --- | --- |
| [AuthServiceTest](../../backend/src/test/java/com/theadbasket/backend/auth/AuthServiceTest.java) | Five Google cases cover disabled provider, disabled default role, new-user creation and token return, verified-email mapping on creation and linking a local account. The Google verifier and persistence are mocked. |
| [GoogleTokenInfoTest](../../backend/src/test/java/com/theadbasket/backend/auth/dto/GoogleTokenInfoTest.java) | Five mapping cases cover the standard payload, Boolean true, legacy alias, false and unknown claims. |

With Java 25 and Maven installed, run from the repository root.

```bash
cd backend
mvn test -Dtest=AuthServiceTest,GoogleTokenInfoTest
```

The cases above do not exercise a live provider or the complete HTTP exchange. No dedicated verifier test was found. Confirm the expected decisions in Section 12 with the team before turning them into acceptance criteria.
