# Technical Document: Advertiser Profile Settings, Registration Hardening & Config-Driven LOVs

- **PR Link / Ticket:** Advertisement-Market/advertisement#130
- **Branch:** `master`
- **Author:** @vedant
- **Date:** 2026-12-13
- **Module / Package:**
  - `backend/src/main/java/com/theadbasket/backend/advertiser/`
  - `backend/src/main/java/com/theadbasket/backend/lov/`
  - `backend/src/main/java/com/theadbasket/backend/registration/`
  - `backend/src/main/java/com/theadbasket/backend/common/`
  - `frontend/src/pages/AdvertiserDashboard/`
  - `frontend/src/pages/AdvertiserRegister/`
  - `frontend/src/features/advertiser/`
  - `frontend/src/router/AppRoutes.jsx`

---

## 1. Overview & Business Requirements

- **Goal:** Deliver end-to-end Advertiser Profile Settings (`GET` / `PUT /api/advertiser/profile`), protect the Advertiser Dashboard route, align the Advertiser Registration wizard with Owner Registration UX and config-driven LOVs, and harden registration/profile input sanitization under Spring Boot 4 / Jackson 3.
- **User Impact:**
  - **Advertisers** can view and edit their account identity, business details, industries, and office address from a real Settings tab in `AdvertiserDashboard` with URL tab sync, unsaved-change guards, and PIN auto-lookup.
  - **New Advertisers** get a streamlined 5-step registration wizard (Steps 4 & 5 deferred pending product decision), 6-box email & mobile OTP verification (with Step 1 → Step 3 email OTP reuse), Owner-matched upload zones and red inline validation, and `sessionStorage` draft persistence across refreshes.
- **Key Decisions:**
  - No schema migration required: `users`, `advertiser_profiles`, `advertiser_industries`, and `addresses` already exist, with `uq_advertiser_profiles_gst` guarding against concurrent duplicate GST writes.
  - Concurrency on profile updates is last-write-wins; `accountEmail` is immutable here.
  - Jackson 3 (`tools.jackson.databind`) is used by Spring Boot 4 HTTP converters, so `@SanitizeText` / `SanitizingTextDeserializer` was migrated to Jackson 3 and reinforced by compact-constructor sanitization.
  - Business Types and Industries are config-driven via `LovService` + `messages.properties` + `/api/lov/*`.

---

## 2. Backend Architecture & Component Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Controller as AdvertiserProfileController
    participant Service as AdvertiserProfileService
    participant Lov as LovService
    participant Repo as AdvertiserProfileRepository
    database DB as PostgreSQL

    Client->>Controller: GET /api/advertiser/profile (Bearer JWT)
    Controller->>Service: getProfile(principal.id())
    Service->>Repo: findByUserId(userId) [@EntityGraph]
    Repo->>DB: SELECT profile + user + address + industries
    DB-->>Repo: Entity
    Repo-->>Service: AdvertiserProfile
    Service-->>Controller: AdvertiserProfileResponse
    Controller-->>Client: 200 OK

    Client->>Controller: PUT /api/advertiser/profile (Bearer JWT)
    Controller->>Service: updateProfile(principal.id(), req)
    Service->>Lov: resolveAdvertiserBusinessType / resolveAdvertiserIndustries
    Service->>Service: AdvertiserInputNormalizer.normalizeWebsite / normalizeCode
    Service->>Repo: existsByGstNumberAndUserIdNot(gst, userId)
    Service->>Repo: saveAndFlush(profile)
    Repo->>DB: UPDATE users, advertiser_profiles, addresses, advertiser_industries
    DB-->>Repo: Updated row
    Service-->>Controller: AdvertiserProfileResponse
    Controller-->>Client: 200 OK
```

---

## 3. API Specification & Contracts

### Endpoint 1: `GET /api/advertiser/profile`
- **Authentication / Roles:** `ROLE_ADVERTISER` (`Authorization: Bearer <jwt>`)
- **Response `200 OK`:**
  ```json
  {
    "userId": 42,
    "accountEmail": "founder@nimbusfoods.in",
    "firstName": "Aarav",
    "lastName": "Mehta",
    "phone": "9876543210",
    "role": "ADVERTISER",
    "authProvider": "LOCAL",
    "profileId": 15,
    "companyName": "Nimbus Foods Pvt. Ltd.",
    "businessType": "Corporate",
    "website": "https://nimbusfoods.in",
    "gstNumber": "27AABCN1234F1Z5",
    "panNumber": "AABCN1234F",
    "contactDesignation": "Marketing Director",
    "contactEmail": "marketing@nimbusfoods.in",
    "industries": ["FMCG", "Fashion"],
    "address": {
      "line1": "Plot 42, Sector 18",
      "line2": "Vashi",
      "landmark": "Near Inorbit Mall",
      "city": "Navi Mumbai",
      "state": "Maharashtra",
      "pincode": "400703"
    },
    "updatedAt": "2026-12-07T14:30:00Z"
  }
  ```
- **Errors:** `401 AUTHENTICATION_REQUIRED`, `403 ACCESS_DENIED`, `404 ADVERTISER_PROFILE_NOT_FOUND`.

### Endpoint 2: `PUT /api/advertiser/profile`
- **Authentication / Roles:** `ROLE_ADVERTISER`
- **Request Body:** Flat address fields (`addressLine1`, `addressLine2`, `landmark`, `city`, `state`, `pincode`) plus identity/business fields (`firstName`, `lastName`, `phone`, `companyName`, `businessType`, `website`, `gstNumber`, `panNumber`, `contactDesignation`, `contactEmail`, `industries`).
- **Response `200 OK`:** Same schema as `GET /api/advertiser/profile`.
- **Errors:** `400 VALIDATION_FAILED` (with `fieldErrors`), `401`, `403`, `404 ADVERTISER_PROFILE_NOT_FOUND`, `409 GST_ALREADY_EXISTS`.

### Endpoint 3: `GET /api/lov/advertiser-business-types` & `GET /api/lov/advertiser-industries`
- **Authentication / Roles:** Public (`PermitAll`), returning `List<LovOption(code, label)>` backed by `AdvertiserBusinessType`, `AdvertiserIndustry`, and `messages.properties`.

### Endpoint 4: `POST /api/auth/register/advertiser` (Hardening & Optional Brief)
- `project` (`CampaignBriefRequest`) is now optional (`@Valid` without `@NotNull`) while Steps 4 & 5 are commented out in the frontend.
- Enforces `AdvertiserInputNormalizer` (`normalizeWebsite`, `normalizeCode`), `LovService` (`resolveAdvertiserBusinessType`, `resolveAdvertiserIndustries`), duplicate GST pre-check (`409 GST_ALREADY_EXISTS`), and Jackson 3 `@SanitizeText` + compact-constructor sanitization.

---

## 4. Database & Storage Changes
- **Flyway Migration Script:** None required (reuses `users`, `advertiser_profiles`, `advertiser_industries`, `addresses`, and `uq_advertiser_profiles_gst`).
- **Entity Lifecycle:** `AdvertiserProfile` replaces `@EntityListeners(AuditingEntityListener.class)` with `@PrePersist`, `@PreUpdate`, and `touchUpdatedAt()` so User-only or Address-only updates advance `updated_ts`.
- **Repository:** Added `@EntityGraph(attributePaths = {"user", "address", "industries"}) findByUserId(Long)`, `existsByGstNumber(String)`, and `existsByGstNumberAndUserIdNot(String, Long)` on `AdvertiserProfileRepository`.

---

## 5. Frontend Architecture & User Journey

```mermaid
graph TD
    AppRoutes[AppRoutes + ProtectedRoute role=ADVERTISER]
    AppRoutes --> Dash[AdvertiserDashboard]
    Dash --> Sidebar[Sidebar + GuardedLink]
    Dash --> Topbar[Topbar + Profile Menu + Logout Guard]
    Dash --> Settings[AdvertiserSettings]
    Dash --> Toast[Toast]

    AppRoutes --> Reg[AdvertiserRegister]
    Reg --> Draft[DraftAndAuthSync + advertiserDraftStorage]
    Reg --> Steps[Step1 / Step2 / Step3 / Step6 / Step7]
```

- **Route Protection (`AppRoutes.jsx`):** `<AdvertiserDashboard />` is wrapped in `<ProtectedRoute role="ADVERTISER" redirectTo={ROUTES.advertisers}>`.
- **Dashboard & Settings (`AdvertiserDashboard.jsx`, `AdvertiserSettings.jsx`):**
  - `?tab=` synced via `useSearchParams` (`replace: true`) against `VALID_TABS`.
  - Centralized dirty guard (`confirmLeaveIfDirty`, `GuardedLink`, `beforeunload`) protects tab switches, Back to Home, and Logout.
  - `AdvertiserSettings` fetches profile (`{ signal }`), fetches `/api/lov/advertiser-business-types` and `/api/lov/advertiser-industries` with `advertiserConstants.js` fallback, handles user-triggered PIN autofill with `AbortController` + sequence ref, compares normalized `isDirty` state, focuses the first invalid field in visual order, updates `AuthProvider` via `updateUser({ firstName, lastName, phone })` (even if unmounted mid-save), and normalizes `industries[0]` / `409 GST_ALREADY_EXISTS` / `500` errors.
- **Advertiser Registration (`AdvertiserRegister.jsx`, `steps.jsx`, `advertiserDraftStorage.js`):**
  - Steps 4 & 5 commented out (`totalSteps={5}`), leaving `Step4` and `Step5` components in `steps.jsx` for future reactivation; `mapAdvertiser` omits `project` (`null`) when skipped.
  - 6-box `OtpBoxes` for login email (Step 1), contact email (Step 3, reusing Step 1 verification when the same email is used), and mobile number (Step 3).
  - Owner-matched `DocUploadZone` lettering/badges, red `.invalid` highlighting (including `MultiSelectDropdown`), and PIN Code positioned above City/State.
  - Explicit-allowlist `sessionStorage` draft persistence (`ab_advertiser_register_draft:*`, 30-min sliding TTL / 2-hr cap) preserving verified email/phone and `selections.industries`, cleared on submit, cancel, logout, and session expiry.

---

## 6. Verification & Testing Evidence

- **Backend (`mvn -o test`):**
  - `RegistrationFlowIntegrationTest`: 18/18 passed (including `<b>Acme</b>` XSS stripping, `javascript:`/`data:`/`http://x.y<script>` website rejection, invalid/empty/markup-only industry rejection, `project: null` registration, and `409 GST_ALREADY_EXISTS`).
  - `AdvertiserProfileControllerTest`: 5/5 passed (auth/role guards, validation, normalization, `&`/`'` round-trip, `updatedAt` advancement, `409 GST_ALREADY_EXISTS`, principal isolation).
  - `AdvertiserProfileServiceTest`: 7/7 passed.
  - `AdvertiserProfileRepositoryTest`: 2/2 passed.
  - `AdvertiserInputNormalizerTest`: 2/2 passed (verifies `LovService` matches `advertiserConstants.js`).
  - `SanitizeTextDeserializationTest`: 4/4 passed; `GlobalExceptionHandlerConstraintTest`: 5/5 passed.
- **Frontend (`vitest`, `eslint`, `vite build`):**
  - `AdvertiserSettings.test.jsx` (6/6), `AdvertiserDashboard.navigation.test.jsx` (2/2), `AppRoutes.advertiser.test.jsx` (3/3), `AuthProvider.test.jsx` (1/1), `AdvertiserRegister.test.jsx` (6/6), `advertiserDraftStorage.test.jsx` (4/4), `registrationMappers.test.js` (41/41), `validators.test.js` (27/27) — all passed.
  - `npm run lint` and `npm run build` in `frontend/` passed with exit code 0.
