# Backend + Frontend Technical Document: Dimension Range Validation & Owner Dashboard Overview Cleanup

- **PR Link / Ticket:** Advertisement-Market/advertisement#117
- **Branch:** `fix/cosmetic-fixes`
- **Date:** 2026-12-11
- **Module / Package:**
  - `frontend/src/pages/OwnerRegister`
  - `frontend/src/pages/NewBillboardListing`
  - `frontend/src/pages/OwnerDashboard`
  - `frontend/templates`
  - `backend/src/main/java/com/theadbasket/backend/registration/dto`
  - `backend/src/main/java/com/theadbasket/backend/owner/dto`

---

## 1. Overview & Business Requirements

- **Goal:** Make billboard dimension limits unambiguous before submission across both client and server layers, and simplify the Owner Dashboard **Overview** tab by removing the redundant mini calendar while keeping the dedicated **Availability Calendar** and **Booking Rules** intact.
- **User Impact:**
  - **Owners creating or registering a billboard** immediately see explicit allowed ranges (`Allowed range: 1–200 ft` for Width, `1–100 ft` for Height, `0–300 ft` for Ground height) and receive consistent validation messages both client-side and server-side.
  - **Owners viewing the dashboard** get a cleaner, gap-free Overview without a duplicate calendar widget, no duplicate smaller Topbar heading on pages that already have a `PageHeader` (#116), and a focused `BookingRulesCard` with **Advance Notice (7 days)** removed while **Minimum Duration** is retained (#111).
- **Core Requirements Addressed:**
  1. Replace `"Typical range: ..."` helper text with `"Allowed range: ..."` on Width, Height, and Ground height across both Owner Registration and New Billboard Listing forms (and static HTML templates).
  2. Keep existing min/max rejection while making helper text and error wording consistent across React forms, templates, and tests.
  3. Enforce the same min/max dimension bounds server-side via Jakarta Bean Validation on `BillboardListingRequest`, `BillboardListingCreateRequest`, and `BillboardListingUpdateRequest`.
  4. Remove `MiniCalendar` and its unused `calData` / Overview availability fetch wiring from `Overview`, and reflow the Overview grid so no empty gap remains.
  5. Preserve the dedicated **Availability Calendar** tab (`CalendarPage`) and **Booking Rules (Minimum Duration)** (`BookingRulesCard`), while removing **Advance Notice (7 days)** (#111).
  6. Remove the duplicate smaller Topbar heading on non-overview Owner Dashboard tabs that already display a `PageHeader` (#116).

---

## 2. Architecture & Layout Changes

```mermaid
flowchart TD
    A["Dimension Input (Width / Height / Ground Height)"] --> B["Helper Text: Allowed range (1-200, 1-100, 0-300 ft)"]
    A --> C["Frontend Validation (steps.jsx / validate / owner-register.html)"]
    C -- "Invalid / Out of Range" --> D["Consistent Error Message"]
    C -- "Valid" --> E["API Request"]
    E --> F["Backend DTO Bean Validation (@DecimalMin / @DecimalMax)"]
    F -- "Bypassed Client" --> G["400 Bad Request with Matching Field Error"]
    F -- "Valid" --> H["Persisted"]
```

```mermaid
flowchart LR
    subgraph Overview["Owner Dashboard — Overview Tab"]
        direction TB
        Stats["StatCards"] --> Row1["content-grid: My Listings (1fr) | Quote Requests (336px)"]
        Row1 --> Row2["Revenue — Last 6 Months (gridColumn: 1 / -1)"]
    end
```

---

## 3. Detailed Changes by Layer & Commit

### 3.1 Dimension Range Helper Text & Server-Side Bounds (`43e7818`)

- **Backend DTOs:**
  Enforced min/max bounds with `@DecimalMin` and `@DecimalMax` so API callers cannot bypass frontend limits:

  | File | Field | Constraints Enforced |
  | :--- | :--- | :--- |
  | `backend/src/main/java/com/theadbasket/backend/registration/dto/BillboardListingRequest.java` | `widthFt` | `@NotNull`, `@DecimalMin("1")`, `@DecimalMax("200")`, `@Digits(integer = 6, fraction = 2)` |
  | `backend/src/main/java/com/theadbasket/backend/registration/dto/BillboardListingRequest.java` | `heightFt` | `@NotNull`, `@DecimalMin("1")`, `@DecimalMax("100")`, `@Digits(integer = 6, fraction = 2)` |
  | `backend/src/main/java/com/theadbasket/backend/registration/dto/BillboardListingRequest.java` | `groundHeightFt` | `@PositiveOrZero(message = "Ground height cannot be negative.")`, `@DecimalMax("300")`, `@Digits(integer = 3, fraction = 2)` |
  | `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingCreateRequest.java` | `widthFt`, `heightFt`, `groundHeightFt` | Same `1–200`, `1–100`, `0–300` bounds |
  | `backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingUpdateRequest.java` | `widthFt`, `heightFt`, `groundHeightFt` | Same `1–200`, `1–100`, `0–300` bounds (nullable for PATCH) |

- **Backend Unit Tests:**
  - Added `backend/src/test/java/com/theadbasket/backend/registration/dto/BillboardDimensionsValidationTest.java` covering boundary values (`1`, `200`, `100`, `0`, `300`) and out-of-range rejections across `BillboardListingRequest`, `BillboardListingCreateRequest`, and `BillboardListingUpdateRequest`.
- **Frontend Forms, Templates & Tests:**
  - Updated `hint` props on `f_bbWidth` (`Allowed range: 1–200 ft`), `f_bbHeight` (`Allowed range: 1–100 ft`), and `f_bbGroundHeight` (`Allowed range: 0–300 ft`) in `frontend/src/pages/OwnerRegister/steps.jsx` and `frontend/src/pages/NewBillboardListing/steps.jsx`.
  - Updated `frontend/templates/owner-register.html` hints, `validateStep(3)` dimension checks, and blur-clamping toast messages to match the React forms.
  - Updated range hint assertions in `frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx` and `frontend/src/pages/NewBillboardListing/NewBillboardListing.test.jsx`.

---

### 3.2 Owner Dashboard Overview Cleanup (`28b7a80`, `848632e`)

- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`:**
  - Removed the `MiniCalendar` component and its render call inside `Overview`.
  - Removed the unused `calData` prop from `Overview` and removed the `page === 'overview'` `availabilityApi.getListingAvailability(primaryListingId)` effect (`hydratedOverviewListingRef` / `primaryListingId`).
  - Reflowed `Overview` so **My Listings** and **Quote Requests** share the top `.content-grid` row and **Revenue — Last 6 Months** spans full width (`gridColumn: '1 / -1'`).
  - Kept the full **Availability Calendar** tab (`CalendarPage`) and **Minimum Duration** in `BookingRulesCard` (`848632e`), while removing the **Advance Notice (7 days)** control from `BookingRulesCard` (`28b7a80`, resolving #111).
- **`frontend/templates/owner-dashboard.html`:**
  - Synced static dashboard markup and retained the Booking Rules panel.
- **`frontend/src/pages/OwnerDashboard/CalendarPage.test.jsx`:**
  - Removed the obsolete `MiniCalendar` hydration test, added a regression test ensuring `Overview` does not render `.avail-calendar` or call `getListingAvailability`, and kept `BookingRulesCard` tests intact.

---

### 3.3 Code Formatting (`a5eaedd`, `326c409`)

- Ran Prettier across `frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`, `frontend/src/pages/OwnerDashboard/CalendarPage.test.jsx`, and `frontend/src/pages/OwnerRegister/steps.jsx`.

---

### 3.4 Topbar Duplicate Heading Removal (`3701e66`, #116)

- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`:**
  - Updated `Topbar` to render `<div className="topbar-title">{title}</div>` only when `title` is truthy, and passed `title={page === 'overview' ? 'Overview' : null}` so the smaller `"Overview"` heading remains on the Overview tab while duplicate topbar titles are removed on all other tabs (`My Listings`, `Availability Calendar`, `Quote Requests`, `Tender Board`, `Analytics`, `Profile`) that already render a `PageHeader`.
- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.css`:**
  - Added `margin-left: auto` on `.topbar-right` so `+ Add Listing`, notifications, and the user avatar remain right-aligned when `.topbar-title` is omitted.
- **`frontend/templates/owner-dashboard.html`:**
  - Updated `showPage` to display `#topbarTitle` only on `overview` and hide it on all other tabs.

---

## 4. Verification

| Suite | Command | Result |
| :--- | :--- | :--- |
| Frontend Dashboard & Calendar | `npm test -- --run src/pages/OwnerDashboard/OwnerDashboard.test.jsx src/pages/OwnerDashboard/CalendarPage.test.jsx` | **2 files, 44 passed** |
| Frontend Registration & Listing | `npm test -- --run src/pages/OwnerRegister/OwnerRegister.test.jsx src/pages/NewBillboardListing/NewBillboardListing.test.jsx src/pages/OwnerRegister/OwnerRegister.scenarios.test.jsx` | **3 files, 103 passed** |
| Backend DTO Validation | `mvn test "-Dtest=BillboardDimensionsValidationTest,AddressValidationTest,PhoneValidationTest"` | **29 tests passed, 0 failures** |
