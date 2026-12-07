# Backend + Frontend Technical Document: Owner Registration Validation, Field Constraints, and New Listing Draft Flow

- **PR Link / Ticket:** Advertisement-Market/advertisement#93
- **Branch:** `fix/owner-registration-validation-and-listing-draft`
- **Date:** 2026-12-07
- **Module / Package:**
  - `frontend/src/pages/OwnerRegister`
  - `frontend/src/pages/NewBillboardListing`
  - `frontend/src/features/register`
  - `frontend/src/features/auth`
  - `frontend/src/lib/validators.js`
  - `backend/src/main/java/com/theadbasket/backend/registration/dto`
  - `backend/src/main/java/com/theadbasket/backend/owner/dto`

---

## 1. Overview & Business Requirements

- **Goal:** Resolve end-to-end validation mismatches, missing error feedback, silent submission failures, and decimal/step UX bugs across the **Billboard Owner Registration** wizard (`OwnerRegister`) and the **New Billboard Listing** flow (`NewBillboardListing`), and align backend DTO numeric precision bounds with frontend constraints.
- **User Impact:**
  - **Billboard Owners registering a new account & first listing** now get immediate, scenario-specific inline validation (red field borders + clear contextual warning messages) instead of cryptic `"This field is required."` errors on malformed numbers, silent Step 6 payload mismatches, or broken OTP resend state.
  - **Existing Owners adding a new billboard listing** no longer experience a silent no-op when clicking **Submit Listing** without uploading at least 2 day photos; the listing is accepted and automatically saved as a **Draft** with a clear message (`Saved as draft — at least 2 daylight photos are required for verification. Add photos later from My Listings to submit for review.`) and a `Draft Saved!` screen, or they can click **Save as Draft** directly. They can later edit the draft from My Listings, upload photos, and submit it for review.
- **Core Requirements Addressed:**
  1. Surface scenario-specific error messages for empty, malformed (`validity.badInput` such as `780000-`), decimal-precision (`maxDecimals`), under-minimum, and over-maximum inputs.
  2. Enforce integer-only stepping (`step="1"`) on billboard width, height, and ground height inputs while still validating numeric bounds.
  3. Wire Step 6 (`Ownership & Compliance`) default radio selections (`f_ownership: 'owned'`, `f_approval: 'approved'`) and surface backend `FieldFormatError` responses directly on the relevant step/field.
  4. Prevent silent submission failure in `NewBillboardListing` when day photos are missing and support saving a listing as a draft without photos.
  5. Enforce matching `@Digits` precision bounds on backend listing DTOs.

---

## 2. Root Causes & Architecture

### 2.1 Root Causes Identified

1. **`validity.badInput` masked as `"This field is required."`:**
   Browsers report `<input type="number">` values like `780000-` as an empty string `""` in React `onChange`, while `input.validity.badInput` is `true`. Previously, validators treated `""` as missing and displayed `"This field is required."`, confusing users who had typed an invalid number.
2. **Decimal increments on dimension inputs:**
   `widthFt`, `heightFt`, and `groundHeightFt` stepped by decimals instead of whole feet (`step="1"`).
3. **Unwired Step 6 defaults & silent `FieldFormatError`:**
   `OwnerRegister` did not initialize `f_ownership` or `f_approval`, and `FieldFormatError` thrown during registration submission was not mapped back onto step fields.
4. **Silent `NewBillboardListing` submit when `< 2` day photos:**
   Clicking **Submit Listing** without meeting the minimum 2 day-photo requirement silently failed without displaying an inline or toast error, and there was no **Save as Draft** action for listings without images.
5. **Missing pricing package & OTP edge-case guards:**
   `PricingTable` lacked a package-count cap (`MAX_PRICING_PACKAGES = 10`) and unit-aware duration limits (`MAX_DURATION_BY_UNIT`), `UploadZone` accepted 0-byte files, and `OtpBoxes` did not reset `countdown` / `digits` cleanly on verification.
6. **Backend `@Digits` gaps:**
   `BillboardListingRequest`, `BillboardListingCreateRequest`, and `BillboardListingUpdateRequest` lacked `@Digits` constraints on `widthFt`, `heightFt`, and `startPrice`.

### 2.2 Validation & Submission Flow (Mermaid)

```mermaid
flowchart TD
    A["User Input in Field / Step"] --> B{"validity.badInput?"}
    B -- "Yes (e.g. '780000-')" --> C["Mark .invalid (red) + Show badInput message"]
    B -- "No" --> D{"Empty & Required?"}
    D -- "Yes" --> E["Mark .invalid (red) + Show required message"]
    D -- "No" --> F{"Validators (min/max/maxDecimals/rules)"}
    F -- "Fails" --> G["Mark .invalid (red) + Show scenario-specific warning"]
    F -- "Passes" --> H["Step Next / Submit Allowed"]

    H --> I{"Flow Type"}
    I -- "OwnerRegister Submit" --> J["POST Registration API with f_ownership='owned', f_approval='approved'"]
    J -- "FieldFormatError" --> K["Map backend field error back to Step & Field"]
    J -- "200/201" --> L["Registration Complete"]

    I -- "NewBillboardListing" --> M{"Has >= 2 day photos & not Draft?"}
    M -- "No (< 2 day photos on new listing)" --> N["Create DRAFT listing + Show draft notice + 'Draft Saved!' SuccessScreen"]
    M -- "Yes (>= 2 day photos)" --> O["Publish / Submit Listing for Review"]
    M -- "Explicit Save as Draft" --> P["Submit with draft option -> 'Draft Saved!' SuccessScreen"]
```

---

## 3. Detailed Changes by Layer

### 3.1 Backend DTO Constraints (`75469d3`)

Added Bean Validation `@Digits` annotations to prevent oversized numeric payloads or excessive fractional digits from bypassing client checks:

| File | Fields Updated | Constraint Added |
| :--- | :--- | :--- |
| `backend/src/main/java/com/theadbasket/backend/registration/dto/BillboardListingRequest.java` | `widthFt`, `heightFt` | `@Digits(integer = 6, fraction = 2)` |
| `backend/src/main/java/com/theadbasket/backend/registration/dto/BillboardListingRequest.java` | `startPrice` | `@Digits(integer = 12, fraction = 2)` |
| `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingCreateRequest.java` | `widthFt`, `heightFt` | `@Digits(integer = 6, fraction = 2)` |
| `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingCreateRequest.java` | `startPrice` | `@Digits(integer = 12, fraction = 2)` |
| `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingUpdateRequest.java` | `widthFt`, `heightFt` | `@Digits(integer = 6, fraction = 2)` |
| `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingUpdateRequest.java` | `startPrice` | `@Digits(integer = 12, fraction = 2)` |

---

### 3.2 Shared Registration & Validation Utilities (`8c3c926`)

- **`frontend/src/lib/validators.js`:**
  - Added `maxDecimals` validator to enforce fractional digit limits cleanly.
- **`frontend/src/features/register/widgets/fields.jsx`:**
  - Enhanced `Field` to detect `validity.badInput` and display scenario-specific messages (`badInput`, `minMessage`, `maxMessage`, and string `required` messages) while marking invalid inputs in red.
- **`frontend/src/features/register/RegisterProvider.jsx`:**
  - Updated `submit(options)` to forward `options` safely to submission handlers (enabling draft-mode submissions without breaking existing callers).
- **`frontend/src/features/auth/pricingPackageDefaults.js`:**
  - Added `MAX_PRICING_PACKAGES`, `MAX_DURATION_BY_UNIT`, `maxDurationForUnit`, and `validatePricingPackages` to centralize pricing table bounds and unit-specific duration validation.

---

### 3.3 Owner Registration Wizard (`bd34026`)

- **`frontend/src/pages/OwnerRegister/OwnerRegister.jsx`:**
  - Initialized Step 6 defaults (`f_ownership: 'owned'`, `f_approval: 'approved'`).
  - Surfaced `FieldFormatError` responses onto the matching registration fields.
  - Aligned Steps 1–6 validation rules and character/numeric limits with backend DTO constraints.
- **`frontend/src/pages/OwnerRegister/steps.jsx`:**
  - Set `step="1"` on billboard dimension inputs (`width`, `height`, `groundHeight`) so stepper arrows increment in whole integers.
  - Applied `validateAs="decimal"` on `f_startPrice` and aligned `maxLength` attributes (e.g., `f_licenseNo` `80`).
  - Clarified upload hint (`JPG, PNG`) and added error surfacing via `OtherBillboardTypeField` and `FootfallField`.
- **`frontend/src/pages/OwnerRegister/widgets.jsx`:**
  - Fixed `OtpBoxes` to reset `countdown` and `digits` properly on verify.
  - Added `required` + `FieldError` support to `TypeGrid` and `SelectWithOther`.
  - Updated `MinBookingInput` with unit-aware maximum (`100` for `YEARS`) and `badInput` handling.
  - Updated `UploadZone` to reject 0-byte files and added a `URL.createObjectURL` guard in `ThumbnailCard`.
  - Enforced 72-character password limit and per-rule checks in `PasswordRulesField`.
- **`frontend/src/pages/OwnerRegister/calendar.jsx`:**
  - Enforced the 10-package cap (`MAX_PRICING_PACKAGES`), wired `validatePricingPackages`, handled `badInput`, and added `.invalid` styling + per-row `.field-error` messages in `PricingTable`.
- **`frontend/src/pages/OwnerRegister/OwnerRegister.css`:**
  - Removed stale `.field-error` `box-shadow` and added `.type-grid.invalid`, `.price-input.invalid`, and disabled button styles (`.btn-next:disabled`, `.btn-submit:disabled`).

---

### 3.4 New Billboard Listing & Draft Flow (`de3b719`)

- **`frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx` & `steps.jsx`:**
  - Updated `validateSubmit` and `onSubmit` so clicking **Submit Billboard Listing →** on a brand-new listing with fewer than 2 day photos automatically saves the listing as a `DRAFT`, displays a warning toast explaining that at least 2 daylight photos are required for verification, and shows the `"Draft Saved!"` `SuccessScreen` so the owner can edit it later from My Listings and submit for review.
  - Added an informational hint under Day Photos on Step 3 and a **Save as Draft** button that submits with the draft option without requiring photos.

---

### 3.5 Test Suite Additions (`a01cc5b`)

- **`frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx`** & **`widgets.test.jsx`:** Updated and expanded unit tests for Step 6 defaults, `badInput`, `PricingTable` bounds, `OtpBoxes` reset, `UploadZone` 0-byte rejection, and `PasswordRulesField`.
- **`frontend/src/pages/OwnerRegister/OwnerRegister.scenarios.test.jsx`:** Added real-world human error scenarios covering malformed numbers, out-of-range dimensions/prices, missing required selections, and multi-step validation recovery.
- **`frontend/src/pages/NewBillboardListing/NewBillboardListing.test.jsx`:** Added tests verifying missing-photo inline/toast errors on submit and successful **Save as Draft** without images.

---

## 4. Verification & Testing Evidence

All frontend tests, frontend lint checks, and targeted backend tests were executed after the final code edit and passed:

| Check | Command | Result |
| :--- | :--- | :--- |
| **Frontend Test Suite** | `cd frontend; npx vitest run` | `25` test files passed, `391` tests passed |
| **Frontend Lint** | `cd frontend; npm run lint` | Exited `0` (no lint errors) |
| **Backend Targeted Suite** | `cd backend; mvn test "-Dtest=RegistrationFlowIntegrationTest,OwnerListingControllerTest,OwnerListingServiceTest,OwnerRegistrationPricingPackagesTest"` | `82` tests run, `0` failures, `0` errors, `0` skipped |

### Commit History on Branch `fix/owner-registration-validation-and-listing-draft`

1. `75469d3` — `fix(backend): enforce @Digits bounds on billboard dimensions and startPrice`
2. `8c3c926` — `feat(register): add maxDecimals validator, badInput/bound messages, and package validation`
3. `bd34026` — `fix(owner-register): wire Step 6 defaults, enforce field constraints, and fix OTP resend`
4. `de3b719` — `fix(billboard-listing): surface missing photo error on submit and add Save as Draft`
5. `a01cc5b` — `test(owner-register): add unit and real-world scenario tests for validation and wiring`

---

## 5. Out of Scope / Deferred Notes

- `MapPin` interactive coordinate picker behavior in `OwnerRegister` was left unchanged.
- `OtpBoxes` backend API integration was not added in this PR (only the local `OtpBoxes` resend/reset state bug caught by tests was fixed).
- Enforcing the minimum 2 day-photo gate on Step 5 inside `OwnerRegister` itself was excluded per scope; the 2 day-photo submit gate applies to `NewBillboardListing`.
