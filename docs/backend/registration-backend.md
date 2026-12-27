# Backend Technical Document: Registration and Onboarding

[Part 1 · Basic registration](#part-1-basic-registration) · [Part 2 · Owner registration and onboarding](#part-2-owner-registration-and-onboarding) · [Part 3 · Advertiser and agency registration](#part-3-advertiser-and-agency-registration)

## 1. Document Metadata & Source Map

| Field | Value |
| :--- | :--- |
| Module / Package | `backend/src/main/java/com/theadbasket/backend/` · `auth` and `registration` |
| Owner | Unassigned, team to confirm |
| Status | `Draft` |
| Last Verified | 2026-12-24 (static source review) |
| Source revision | `bd351fa` |
| Linked Functional Doc | [Registration and onboarding](../functional/registration-and-onboarding.md) |
| Linked Frontend Tech Doc | [Registration UI and request mapping](../frontend/registration-frontend.md) |
| Related PRs / ADRs | [#54 · Owner registration](../prs/PR-54-jwt-owner-registration-flow.md), [#127 · Owner onboarding](../prs/PR-127-owner-onboarding-real-state.md), [#130 · Advertiser registration](../prs/PR-130-advertiser-profile-settings-and-registration-hardening.md) |

## 2. Purpose & Ownership Boundaries

The auth package creates basic identities and issues sessions. The registration package binds a marketplace role to a new or existing identity and writes its profile. Owner registration also creates an initial listing. Advertiser registration accepts an optional first brief.

File transfer, listing submission, moderation and subsequent campaign actions are independent requests. A successful registration response only confirms the registration transaction.

## 3. Architecture & Component Interaction

This sequence shows the owner path, where choosing the correct endpoint changes how the server obtains identity and handles existing sessions.

```mermaid
sequenceDiagram
    participant UI as Owner form
    participant API as Controller
    participant S as Owner service
    participant R as Repositories
    participant T as Token services
    alt New account
        UI->>API: New owner
        API->>S: registerAnonymous
        S->>R: Create local owner
    else Signed-in member
        UI->>API: Member onboarding
        API->>S: onboardMember
        S->>R: Lock and check user
        S->>R: Save owner role
    end
    S->>R: Save profile and draft
    opt Member promotion
        S->>T: Revoke previous refresh tokens
    end
    S->>T: Issue session with listing ID
    S-->>API: AuthResponse
    API-->>UI: 201 and cookie
```

## 4. Key Classes & Responsibilities

Paths are relative to [com.theadbasket.backend](../../backend/src/main/java/com/theadbasket/backend/).

| Class / interface | Layer | Responsibility | Key methods |
| --- | --- | --- | --- |
| [AuthController](../../backend/src/main/java/com/theadbasket/backend/auth/AuthController.java), `AuthService` | Web and service | Basic account, Google identity and session issuance | `register`, `loginWithGoogle`, `issueTokensFor` |
| [RegistrationController](../../backend/src/main/java/com/theadbasket/backend/registration/RegistrationController.java) | Web | Bind role-specific requests and set refresh cookie. Only advertiser and agency use the optional principal here. | `registerOwner`, `registerAdvertiser`, `registerAgency` |
| [OnboardingController](../../backend/src/main/java/com/theadbasket/backend/registration/OnboardingController.java) | Web | Obtain member ID from authentication | `onboardOwner` |
| [AccountRegistrar](../../backend/src/main/java/com/theadbasket/backend/registration/AccountRegistrar.java) | Service | New local account or member promotion | `createAnonymous`, `attachOrCreate` |
| [OwnerRegistrationService](../../backend/src/main/java/com/theadbasket/backend/registration/OwnerRegistrationService.java) | Service | Save profile, first listing and related records | `registerAnonymous`, `onboardMember`, `persistOwnerArtifacts` |
| [AdvertiserRegistrationService](../../backend/src/main/java/com/theadbasket/backend/registration/AdvertiserRegistrationService.java) | Service | Resolve business values, check GSTIN and optionally save a brief | `register`, `CampaignBriefMapper.fromRegistration` |
| [AgencyRegistrationService](../../backend/src/main/java/com/theadbasket/backend/registration/AgencyRegistrationService.java) | Service | Save agency profile and capability collections | `register`, `toPortfolio` |
| `UserRepository`, profile repositories | Spring Data JPA | Email lookup, account locking and persistence | `existsByEmailIgnoreCase`, `findByIdForUpdate`, `save` |

## 5. Configuration, Environment Variables & Constants

| Name / property | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `app.roles.enabled` | Role list | MEMBER, OWNER, ADVERTISER, AGENCY | [feature-policy.yml](../../backend/config/feature-policy.yml) | Allowed registration roles |
| `app.auth-providers.enabled` | Provider list | LOCAL, GOOGLE | Feature policy | New identity providers |
| `app.auth.default-role` | Role | MEMBER | `AUTH_DEFAULT_ROLE` | Basic registration without a role and new Google accounts |
| `app.auth.password-min-length`, `password-max-length` | Integers | 8, 72 | `AUTH_PASSWORD_MIN_LENGTH`, `AUTH_PASSWORD_MAX_LENGTH` | New password length. Request DTOs also cap passwords at 72. |
| `app.jwt.access-token-expiration`, `refresh-token-expiration` | Durations | 15m, 7d | [application.yml](../../backend/src/main/resources/application.yml) | Access and refresh lifetimes |
| `app.cookie` | Cookie properties | `refreshToken`, `/api/auth`, Strict | YAML and `COOKIE_SECURE` (false by default) | Refresh cookie scope and transport. `AuthCookieService` sets HttpOnly. |
| `app.listings.moderation-required` | Boolean | true | `LISTINGS_MODERATION_REQUIRED` | Destination after a separate listing submit |

JWT signing uses `JWT_SECRET`. Google verification uses `GOOGLE_CLIENT_ID` and `GOOGLE_TOKENINFO_URI`. Keep deployment values outside the document.

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

All registration requests use JSON without path or query parameters. The five registration and onboarding POSTs return `201 Created` with [AuthResponse](../../backend/src/main/java/com/theadbasket/backend/auth/dto/AuthResponse.java) and a refresh cookie. Google sign-in returns `200 OK`.

#### Part 1. Basic registration

**`POST /api/auth/register`** · Public · [RegisterRequest](../../backend/src/main/java/com/theadbasket/backend/auth/dto/RegisterRequest.java)

```json
{
  "firstName": "Asha",
  "lastName": "Rao",
  "email": "asha@example.com",
  "phone": "+91 9876543210",
  "password": "ExampleOnly7!"
}
```

Names are required (80 characters each), email is required (180 maximum), and phone is optional in the API. `AuthService.register` checks LOCAL and the selected role, lowercases and trims email, checks duplicates, validates password length, hashes the password and saves the user. The UI omits the optional `role`. A caller supplying an enabled role changes the stored role without creating its profile.

**`POST /api/auth/google`** · Public · `GoogleLoginRequest` with `idToken`. After verification the service looks up the Google subject, then email. It can link an existing identity or create a Google user with the default role and no local password.

#### Part 2. Owner registration and onboarding

| Endpoint | Request contract | Account handling |
| --- | --- | --- |
| `POST /api/auth/register/owner` | [OwnerRegistrationRequest](../../backend/src/main/java/com/theadbasket/backend/registration/dto/OwnerRegistrationRequest.java) | Public new-account path. Requires `accountEmail` and password. The handler does not use a bearer identity to promote an account. |
| `POST /api/onboarding/owner` | [OwnerOnboardingRequest](../../backend/src/main/java/com/theadbasket/backend/registration/dto/OwnerOnboardingRequest.java) | Authenticated member. Takes the ID from the principal. Email and password are absent from this DTO. |

Example member onboarding body. For a new owner, add `accountEmail` and `password` at the top level.

```json
{
  "firstName": "Asha", "lastName": "Rao", "phone": "+91 9876543210",
  "companyName": "Example Outdoor", "addressLine1": "10 Park Road",
  "city": "Pune", "state": "Maharashtra", "pincode": "411001",
  "billboard": {
    "name": "Station Road East", "addressLine1": "12 Station Road",
    "city": "Pune", "state": "Maharashtra", "pincode": "411001",
    "type": "LED Digital", "widthFt": 40, "heightFt": 25, "facing": "North",
    "trafficType": "City / Urban", "audienceType": "Commuters",
    "startPrice": 9500, "minBookingValue": 3, "minBookingUnit": "MONTHS"
  },
  "acceptedTerms": true
}
```

The member path locks the user before checking enabled state and role. It updates supplied names, fills only a missing phone and preserves email, verification and password. Both paths save the office and billboard addresses separately. The listing mapper resolves configured values, retains companion text for `OTHER`, validates packages and stores the requested duration and normalized days. Three months become 90 days.

The response includes `initialListingId`. Media sync and listing submission use that ID under `/api/owner/listings/{id}/media/sync` and `/api/owner/listings/{id}/submit`, respectively.

#### Part 3. Advertiser and agency registration

Both endpoints accept an optional authenticated principal. For guests, include `accountEmail` and `password`. For members, the principal selects the existing account. Both require `acceptedTerms: true`, structured address and contact details.

**`POST /api/auth/register/advertiser`** · [AdvertiserRegistrationRequest](../../backend/src/main/java/com/theadbasket/backend/registration/dto/AdvertiserRegistrationRequest.java) · Example member request

```json
{
  "companyName": "Example Foods", "businessType": "Corporate",
  "industries": ["FMCG"], "firstName": "Ravi",
  "contactDesignation": "Marketing Lead", "contactEmail": "team@example.com",
  "contactPhone": "+91 9876543210", "addressLine1": "10 Park Road",
  "city": "Pune", "state": "Maharashtra", "pincode": "411001",
  "project": null, "acceptedTerms": true
}
```

Validate any website as HTTP(S) with a host. Resolve business type and 1–20 industry entries through `LovService`. Normalize GSTIN and PAN and check supplied GSTIN before creating the account. Save the contact email in lowercase. A non-null valid `project` adds a `PENDING_REVIEW` campaign brief with normalized budget values. The five-step UI leaves it null. Files use a later `POST /api/advertiser/profile/media`.

**`POST /api/auth/register/agency`** · [AgencyRegistrationRequest](../../backend/src/main/java/com/theadbasket/backend/registration/dto/AgencyRegistrationRequest.java) · Example member request

```json
{
  "agencyName": "Example Media", "agencyType": "Full-Service Ad Agency",
  "yearEstablished": 2014, "yearsExperience": "10+ years",
  "addressLine1": "10 Park Road", "city": "Pune",
  "state": "Maharashtra", "pincode": "411001",
  "firstName": "Asha", "lastName": "Rao", "contactDesignation": "Director",
  "contactEmail": "team@example.com", "contactPhone": "+91 9876543210",
  "services": ["OOH Media Planning"], "industries": ["FMCG"],
  "campaignsCompleted": "200+", "pricingModel": "Monthly Retainer",
  "geoCoverage": "Pan India", "languages": ["English", "Hindi"],
  "portfolio": [{"title": "Festival campaign", "meta": "Pune"}],
  "acceptedTerms": true
}
```

The request requires both contact names and nonempty service and industry lists. The service copies collections and turns portfolio entries into title and optional metadata. It does not perform the advertiser-specific industry lookup or GSTIN precheck.

**Shared success response** · abbreviated owner example with redacted credentials

```json
{
  "accessToken": "<redacted>", "refreshToken": "<redacted>",
  "tokenType": "Bearer", "expiresIn": 900,
  "user": {"id": 42, "role": "OWNER", "onboarded": true, "hasPassword": true},
  "initialListingId": 87
}
```

`expiresIn` is in seconds. `initialListingId` is null for non-owner registrations. The response has no campaign ID. See §10 for failure codes.

### 6.2 Internal Service Contracts / Events

`AccountRegistrar.createAnonymous` checks LOCAL and credentials, normalizes email, encodes the password and calls `saveAndFlush`. `attachOrCreate` delegates to that path without a principal. Otherwise it loads the user, rejects an onboarded role and assigns the target role. A password is set only when the account lacks one and a value was supplied.

`persistOwnerArtifacts` saves the profile and listing, creates initial availability blocks and requests an onboarding notification. The owner promotion path revokes earlier refresh tokens before `issueTokensFor(user, listingId)`. Advertiser and agency use `issueTokensFor(user)`.

## 7. Data Model & Persistence

[Flyway migrations](../../backend/src/main/resources/db/migration/) define the following relationships.

| Area | Tables and constraints | Migrations |
| --- | --- | --- |
| Identity | `users` has unique email. `refresh_tokens` tracks expiry and revocation. | V1, V3, V4 |
| Profiles | `owner_profiles`, `advertiser_profiles` and `agency_profiles` each have a unique user FK. `addresses` holds structured locations. Advertiser GSTIN has a unique constraint. | V2, V3 |
| Owner | `billboard_listings`, `notifications`, `billboard_media`, `billboard_availability_blocks`, `billboard_pricing_packages` | V2–V3, V5–V11 |
| Advertiser | `advertiser_industries`, `campaign_briefs`, `advertiser_media` | V2, V13–V15 |
| Agency | `agency_services`, `agency_industries`, `agency_expertise_tags`, `agency_languages`, `agency_portfolio_items` join the agency profile. | V2 |

Registration writes go to the database. The browser's draft expiry does not apply to a saved listing.

## 8. State & Lifecycle Management

```mermaid
stateDiagram-v2
    [*] --> DRAFT : owner registration
    DRAFT --> DRAFT : save media
    DRAFT --> PENDING_APPROVAL : submit with moderation
    DRAFT --> ACTIVE : submit without moderation
```

The diagram ends at first submission. `OwnerListingService` checks stored day photos and requires at least two. Registration methods are transactional. An exception that rolls back profile creation also rolls back the account mutation. A later media request cannot roll back that transaction.

`findByIdForUpdate` serializes competing member-to-owner promotions. A repeat may return 409. Advertiser and agency use ordinary `findById` without the owner lock or explicit revoke-all step. Do not assume the same retry semantics across roles.

## 9. Security, Authorization & Validation

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) permits the registration endpoints and requires authentication for `/api/onboarding/**`. The owner service checks enabled state and membership. The other two role services check role availability and delegate identity handling to the registrar.

Controllers bind `@Valid` requests. Nested billboard and project constraints apply when supplied. Role DTOs require `@AssertTrue` consent. The basic DTO has no consent or registration OTP field. BCrypt protects local passwords. The current response exposes the refresh value in JSON as well as the HttpOnly cookie. Redact both tokens, cookies, contact fields and tax identifiers in diagnostic output.

## 10. Error Handling & Observability

[GlobalExceptionHandler](../../backend/src/main/java/com/theadbasket/backend/common/web/GlobalExceptionHandler.java) translates domain exceptions and validation failures. Clients should use the status and `errorCode` for recovery.

| HTTP | Condition | Handling |
| --- | --- | --- |
| 400 | Invalid fields, disabled role/provider or missing credentials | Correct input or check configuration. `attachOrCreate` also returns 400 for `ALREADY_REGISTERED` or an unresolved signed-in ID. |
| 401 | Missing authentication for owner onboarding or missing locked user | Recover the session before retrying. |
| 403 | `ACCOUNT_DISABLED` during owner promotion | Stop onboarding. |
| 409 | `EMAIL_ALREADY_EXISTS` or `GST_ALREADY_EXISTS` | Sign in to the existing account or correct the advertiser GSTIN. |
| 409 | Owner onboarding finds `ALREADY_REGISTERED` or `ROLE_CONFLICT` | Distinguish a previous successful promotion from a different existing role. |

The registration services log completion at INFO with user ID. Check the first listing ID and its stored status separately when diagnosing upload or review failures. No dedicated registration counter is assumed.

## 11. Dependencies

Spring MVC, Security, Bean Validation, Spring Data JPA, Flyway and PostgreSQL support the request path. Internal dependencies include JWT and refresh services, configured lists of values, pricing, availability, notifications and campaign mapping. Google verification is specific to the Google endpoint.

## 12. Known Limitations, Trade-offs & Technical Debt

- A role on an identity alone does not prove a related profile exists. Check the profile table when diagnosing direct basic API registrations.
- Agency contact email is required by the DTO but is not copied to a separate profile field. The service accepts `keyClients` when present. See the frontend document for the current mapping gap.
- The owner welcome message can precede actual listing submission. No confirmation email or 48-hour agency review guarantee is established by these registration services.

## 13. Local Testing & Verification

Run from the repository root with JDK 25 and Maven. The second command targets the PostgreSQL concurrency test explicitly and needs Docker to exercise the lock.

```bash
cd backend
mvn test -Dtest="AuthServiceTest,AuthFlowIntegrationTest,AccountRegistrarTest,RegistrationFlowIntegrationTest,OwnerRegistrationPricingPackagesTest,AddressValidationTest,BillboardDimensionsValidationTest,CampaignBriefValidationTest,FreeTextFormatValidationTest,PhoneValidationTest"
mvn test -Dtest=OwnerOnboardingConcurrencyIT
```

| Suite | Coverage |
| --- | --- |
| [AuthServiceTest](../../backend/src/test/java/com/theadbasket/backend/auth/AuthServiceTest.java), [AuthFlowIntegrationTest](../../backend/src/test/java/com/theadbasket/backend/auth/AuthFlowIntegrationTest.java) | Password encoding, disabled policies, duplicate email, register → login → current user |
| [AccountRegistrarTest](../../backend/src/test/java/com/theadbasket/backend/registration/AccountRegistrarTest.java) | Guest creation, provider restriction and member eligibility |
| [RegistrationFlowIntegrationTest](../../backend/src/test/java/com/theadbasket/backend/registration/RegistrationFlowIntegrationTest.java) | MockMvc on H2. Profile writes, optional brief, advertiser validation, owner blocks, token rotation and conflicts. Includes request fixtures for all three roles. |
| [OwnerRegistrationPricingPackagesTest](../../backend/src/test/java/com/theadbasket/backend/registration/OwnerRegistrationPricingPackagesTest.java) and [DTO tests](../../backend/src/test/java/com/theadbasket/backend/registration/dto/) | Pricing, addresses, dimensions, brief, free text and phone validation |
| [OwnerOnboardingConcurrencyIT](../../backend/src/test/java/com/theadbasket/backend/registration/OwnerOnboardingConcurrencyIT.java) | Concurrent promotion using PostgreSQL 16 via Testcontainers. Skips when Docker is unavailable. |
