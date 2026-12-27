# Frontend Technical Document: Registration and Onboarding

[Part 1 · Basic registration](#part-1-basic-registration) · [Part 2 · Owner registration and onboarding](#part-2-owner-registration-and-onboarding) · [Part 3 · Advertiser and agency registration](#part-3-advertiser-and-agency-registration)

## 1. Document Metadata & Source Map

| Field | Value |
| :--- | :--- |
| Module / Feature | `frontend/src/features/auth`, `features/register` and the three registration pages |
| Owner | Unassigned, team to confirm |
| Status | `Draft` |
| Last Verified | 2026-12-24 (static source review) |
| Source revision | `bd351fa` |
| Linked Functional Doc | [Registration and onboarding](../functional/registration-and-onboarding.md) |
| Linked Backend Tech Doc | [Registration APIs and persistence](../backend/registration-backend.md) |
| Related PRs / ADRs | [#54 · Owner registration](../prs/PR-54-jwt-owner-registration-flow.md), [#127 · Owner onboarding](../prs/PR-127-owner-onboarding-real-state.md), [#130 · Advertiser registration](../prs/PR-130-advertiser-profile-settings-and-registration-hardening.md) |

## 2. Purpose & Ownership Boundaries

The registration UI collects details, validates each step, maps fields to requests and resumes eligible uploads. The authentication context applies the returned session. Server policy decides eligibility, persists profiles and controls listing status.

Paths in this document start at [frontend/src](../../frontend/src/).

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page component | Auth / role guard | Description |
| --- | --- | --- | --- |
| Current page | `AuthModal` → `RegisterView` | Guest action | Quick sign-up through the dialog. There is no dedicated basic registration route. |
| `/owners/register` | `OwnerRegister` | Public page | Guest registration or protected member onboarding |
| `/advertisers/register` | `AdvertiserRegister` | Public page | Five active company registration steps |
| `/agencies/register` | `AgencyRegister` | Public page | Seven agency registration steps |

[AppRoutes.jsx](../../frontend/src/router/AppRoutes.jsx) mounts the three pages directly. Access to a form does not establish eligibility to change roles.

### 3.2 Component Hierarchy

```mermaid
graph TD
    A["AuthModal"] --> B["RegisterView"]
    C["Role registration page"] --> D["RegisterProvider"]
    D --> E["RegisterShell"]
    E --> F["WizardBody"]
    F --> G["Active step"]
    F --> H["SuccessScreen"]
    G --> I["Role mapper"]
    B --> J["AuthProvider"]
    I --> J
    J --> K["authApi and apiClient"]
```

The page handles submission and passes wizard state to the mapper. Both paths then call the auth context.

## 4. Key Components, Hooks & Utilities

| File / symbol | Type | Responsibility | Key inputs |
| --- | --- | --- | --- |
| [AuthModal.jsx](../../frontend/src/features/auth/AuthModal/AuthModal.jsx) | Dialog | Switch views and submit basic registration | `submitVariant`, form data |
| [RegisterProvider.jsx](../../frontend/src/features/register/RegisterProvider.jsx) | Context provider | Own fields, selections, step progression, messages and submission guard | `validate`, `validateSubmit`, `onSubmit` |
| [RegisterShell.jsx](../../frontend/src/features/register/RegisterShell.jsx) | Layout | Step navigation and cancellation | Step definitions, `onCancel` |
| [usePincode.js](../../frontend/src/features/register/usePincode.js) | Hook | Look up a six-digit PIN on blur, fill blank city/state and allow manual entry on failure | PIN, city, state and optional area field names |
| [registrationMappers.js](../../frontend/src/features/auth/registrationMappers.js) | Mapping | Build role-specific JSON and omit UI-only fields | `data`, `selections` where applicable |
| [AuthProvider.jsx](../../frontend/src/context/AuthProvider.jsx) | Session context | Apply credentials and expose the full response to the caller | `accessToken`, `user`, `initialListingId` |
| [mediaSyncBatcher.js](../../frontend/src/features/owner/mediaSyncBatcher.js) | Utility | Plan sequential uploads and skip completed IDs on retry | Listing ID, files, cover and completed ID sets |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | String | Empty | `lib/config.js` | Empty uses same-origin requests |
| `VITE_GOOGLE_CLIENT_ID` | String | Empty | `lib/config.js` | Enables Google sign-up when configured |
| `ab_access_token`, `ab_user` | String, JSON | Absent | `lib/authStorage.js` | Session data in local storage. A new session removes legacy `ab_refresh_token`. |
| `ab_owner_register_draft:`, `ab_advertiser_register_draft:` | JSON | Absent | Page draft helpers | Session storage suffix `anon` or `u:<userId>`. Expire 30 minutes after save or two hours after creation, whichever comes first. |
| `MAX_IMAGE_BYTES`, `MAX_DOCUMENT_BYTES`, `MAX_VIDEO_BYTES` | Bytes | 10, 20, 50 MiB | `lib/config.js` | Per-file UI limits by type |
| `MAX_SYNC_BATCH_FILES`, `MAX_SYNC_BATCH_BYTES` | Integers | 10 files, 50 MiB | `features/owner/mediaSyncBatcher.js` | Owner batch planning |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

`useRegister()` exposes field access, selections, current step, submission state and messages. Page callbacks close over the authenticated user. The provider accepts initial data and selections, plus the following callback contract, abbreviated to the fields used here.

```ts
type WizardState = {
  data: Record<string, unknown>
  selections: Record<string, string[]>
  showToast: (message: string, type?: string) => void
}

type WizardCallbacks = {
  validate: (step: number, state: WizardState) => boolean
  validateSubmit: (state: WizardState) => boolean
  onSubmit: (state: WizardState) => Promise<void | boolean>
}
```

Returning `false` from submission keeps the wizard open. A thrown error goes to the provider's error path. The basic dialog uses `useAuth`, the auth modal context and toast context directly.

### 6.2 API Endpoints Consumed

| Endpoint | Client function | Purpose | Request / response |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `authApi.register` | Quick registration | Identity fields → session |
| `POST /api/auth/google` | `authApi.google` | Google sign-in or creation | `idToken` → session |
| `POST /api/auth/register/owner` | `authApi.registerOwner` | New owner | Credentials, profile, billboard → session and listing ID |
| `POST /api/onboarding/owner` | `authApi.onboardOwner` | Promote member | Profile and billboard without credentials → session and listing ID |
| `POST /api/auth/register/advertiser` | `authApi.registerAdvertiser` | Company profile | Company, industries, contact and optional project → session |
| `POST /api/auth/register/agency` | `authApi.registerAgency` | Agency profile | Headquarters, contact, capabilities and business data → session |
| `GET /api/lov/advertiser-business-types`, `GET /api/lov/advertiser-industries` | `advertiserApi.getBusinessTypes`, `getIndustries` | Populate choices | Local options provide initial values |
| `POST /api/owner/listings/{id}/media/sync` | `ownerListingApi.syncMedia` | Transfer owner files | Multipart manifest and files |
| `POST /api/owner/listings/{id}/submit` | `ownerListingApi.submitListing` | Submit saved listing | Listing ID in path |
| `POST /api/advertiser/profile/media` | `advertiserApi.uploadMedia` | Upload one file | Multipart category, file and upload ID |

## 7. State Management, Data Flow & Form Validation

### Part 1. Basic registration

1. `RegisterView` uses required inputs, email validation, an eight-character password minimum and a required consent checkbox. `handleRegister` strips phone formatting and joins the dialing code (default `+91`) to the digits.
2. `registerBasic` sends first and last names, email, phone and password. Neither the role nor a consent flag is sent by this form. The server supplies the default role.
3. `applySession` writes the access token and user, resets the session-expiry guard, updates React state and returns the response. The local form switches to `success`. Google completion closes the dialog instead.

### Part 2. Owner registration and onboarding

[OwnerRegister.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.jsx) orchestrates personal details, business address, billboard, pricing and calendar, media, legal data and review. [steps.jsx](../../frontend/src/pages/OwnerRegister/steps.jsx) renders the controls.

- Guests enter email and a ten-digit mobile with the demo verification flag. The password must match confirmation, contain uppercase, numeric and special characters and be 8–72 characters long. Final validation rechecks the password and terms.
- Check office and billboard PINs separately. Validate conditional “Other” descriptions, daily price (₹100–₹10,000,000), integer booking length against its unit, and package rows before leaving pricing.
- A guest uses `mapOwner(data)`. A signed-in user uses `mapOwnerOnboarding(data)`, which removes `accountEmail` and `password`. Both send a nested `billboard` with pricing packages and blocked ranges.
- [ownerDraftStorage.js](../../frontend/src/pages/OwnerRegister/ownerDraftStorage.js) saves allowed fields only. A guest `409 EMAIL_ALREADY_EXISTS` arms the sign-in handoff and opens the login dialog. Only this explicit handoff migrates the anonymous draft on sign-in.

```mermaid
flowchart TD
    A["Account saved"] --> B{"Listing ID?"}
    B -->|No| C["My Listings"]
    B -->|Yes| D{"Files queued?"}
    D -->|No| E["Keep draft"]
    D -->|Yes| F["Sync batches"]
    F -->|Retryable| G["Retry files"]
    G --> F
    F -->|Success| H{"2+ day photos?"}
    H -->|No| E
    H -->|Yes| I["Submit listing"]
    I -->|Failure| C
    I -->|Success| J["Success"]
```

The page clears the browser draft after the account response. It keeps `initialListingId` and completed upload IDs in refs while mounted. Retry uses the existing listing. After a reload, continue in **My Listings**.

### Part 3. Advertiser and agency registration

| Behavior | [AdvertiserRegister.jsx](../../frontend/src/pages/AdvertiserRegister/AdvertiserRegister.jsx) | [AgencyRegister.jsx](../../frontend/src/pages/AgencyRegister/AgencyRegister.jsx) |
| --- | --- | --- |
| Step order | Components 1, 2, 3, 6, 7. Attachments and review appear as steps 4 and 5. | All seven components in order. Headquarters precedes contact, expertise and business details. |
| Identity | Guests use the same password rules as new owners and demo login email check. Reuse matching email verification or check the contact email separately. Mobile check required. | Guest email must contain `@`. Password needs eight characters and a matching confirmation. Step 3 checks ten phone digits, without requiring the demo OTP result. |
| Member | Reuse the account. A passwordless member may set a password. | Same optional password behavior. |
| Mapping | `mapAdvertiser` separates `f_loginEmail` from `f_email`. A blank project title gives `project: null`. | `mapAgency` parses the establishment year, splits tags and languages, and keeps portfolio rows with a title. |
| Recovery | [advertiserDraftStorage.js](../../frontend/src/pages/AdvertiserRegister/advertiserDraftStorage.js) restores fields and industries. After success, `PostRegistrationUploads` retries a failed category with its original upload ID. | No equivalent browser draft helper or post-registration file queue in this page. |
| Completion | Dashboard action leads to `/advertisers/dashboard`. | **Back to Agency Hub** leads to `/agencies`. |

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI behavior |
| --- | --- | --- |
| Initial / resumed | Open a wizard | Load applicable saved values and prefill user details. Files, passwords and consent are excluded from saved drafts. |
| Invalid | Field or step fails validation | Keep the active step and show the field error or toast. |
| Submitting | Registration in flight | Guard repeat submits. The modal disables its submit button. |
| Server / network error | Rejected request | Map with `apiErrorMessage`. Basic registration shows an alert and toast. Role forms use provider feedback. |
| Expired access | Protected onboarding returns 401 | The client can refresh once and replay. Credential endpoints under `/api/auth/` skip this by default. Avoid a duplicate toast on `SESSION_EXPIRED`. |
| Lost success response | Member retry returns `409 ALREADY_REGISTERED` | Clear stale local session and draft, reopen sign-in and route an owner to My Listings. |
| File too large | Owner sync returns 413 | Replace the file from the saved draft. No automatic retry of the same oversized file. |

## 9. Security, Accessibility & Performance

The browser sends the refresh cookie with credentialed requests. Keep token values and form details out of logs. Drafts include contact information even though they exclude credentials. Registration OTP controls demonstrate UI state only.

The modal traps Tab, restores focus on close, supports Escape and announces errors with `role="alert"`. PIN lookups cancel superseded requests. Owner file batches limit the data sent per request.

## 10. Dependencies

React, React Router and Axios support the views and transport. [authApi.js](../../frontend/src/features/auth/authApi.js) and [apiClient.js](../../frontend/src/lib/apiClient.js) handle session requests. Google Identity Services is optional. PIN lookup uses `api.postalpincode.in` with manual entry on failure.

## 11. Known Limitations, Trade-offs & Technical Debt

- [Agency widgets](../../frontend/src/pages/AgencyRegister/widgets.jsx) write `f_client1`, `f_client2`, etc. `mapAgency` reads `f_client`. Two numbered entries alone produce `keyClients: null`. Portfolio files and logos are absent from the JSON.
- Advertiser success text can imply a submitted brief when no project was sent. Owner success text can appear while a listing remains a draft. Check the saved resource state before assuming submission.
- A successful server response can precede a failed local storage write. Check the account before repeating sign-up.

## 12. Local Testing & Verification

Run from the repository root with frontend dependencies installed.

```bash
cd frontend
npm test -- src/pages/OwnerRegister src/pages/AdvertiserRegister src/pages/AgencyRegister src/features/auth/registrationMappers.test.js src/features/auth/pincodeLookup.test.js src/features/owner/mediaSyncBatcher.test.js src/context/AuthProvider.test.jsx src/lib/apiClient.test.js
npm run lint
npm run build
```

| Test file | What to inspect |
| --- | --- |
| [OwnerRegister.test.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx) | Member payload, duplicate email, lost response, retries and two-photo threshold. Also covers **AuthModal LoginView** 401 rendering and error reset on close and reopen. |
| [OwnerRegister.scenarios.test.jsx](../../frontend/src/pages/OwnerRegister/OwnerRegister.scenarios.test.jsx) | Seven-step walkthrough and blocked submission without consent |
| [AdvertiserRegister.test.jsx](../../frontend/src/pages/AdvertiserRegister/AdvertiserRegister.test.jsx) and [advertiserDraftStorage.test.jsx](../../frontend/src/pages/AdvertiserRegister/advertiserDraftStorage.test.jsx) | PIN, email verification reuse, mobile check, omitted project, expiry and field exclusions |
| [AgencyRegister.test.jsx](../../frontend/src/pages/AgencyRegister/AgencyRegister.test.jsx) and [registrationMappers.test.js](../../frontend/src/features/auth/registrationMappers.test.js) | Headquarters PIN and role payload mappings |
| [AuthProvider.test.jsx](../../frontend/src/context/AuthProvider.test.jsx) and [apiClient.test.js](../../frontend/src/lib/apiClient.test.js) | Session updates and protected owner request replay |
| [mediaSyncBatcher.test.js](../../frontend/src/features/owner/mediaSyncBatcher.test.js) and [pincodeLookup.test.js](../../frontend/src/features/auth/pincodeLookup.test.js) | Batch behavior and PIN parsing |

Component tests use mocked dependencies. For a manual quick sign-up check, use a fresh email, confirm the role after reload and repeat the email to check the alert. The login dialog tests cover a different action.
