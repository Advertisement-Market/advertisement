# Frontend Technical Document: Availability Calendar Navigation, Read-Only Edit Mode, and Blocked-Date Controls

- **PR Link / Ticket:** Advertisement-Market/advertisement#118
- **Branch:** `feat/calendar-updates`
- **Date:** 2026-12-11
- **Module / Package:**
  - `frontend/src/pages/OwnerRegister`
  - `frontend/src/pages/NewBillboardListing`
  - `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & Business Requirements

- **Goal:** Upgrade the availability calendar experience across Owner Registration, New/Edit Billboard Listing, and the Owner Dashboard with direct month/year/Today navigation, prevent accidental edits on the dashboard calendar via a read-only default with explicit Edit mode, add one-click removal for owner-blocked ranges in the sidebar, and ensure price inputs step in whole numbers when scrolled.
- **User Impact:**
  - **Direct Calendar Navigation Everywhere:** Owners can jump directly to any month or year via dropdowns or reset to the current month with a single **Today** button, while keeping the existing `←` / `→` month arrows.
  - **Safer Dashboard Availability Editing:** The dashboard Availability Calendar now opens in **Read-only** mode so stray clicks or drags cannot stage unintended changes. Clicking **Edit availability** enters **Editing** mode with **Save Changes** and **Cancel** (which discards staged edits).
  - **Direct Unblock from Sidebar:** Each entry in **Owner-Blocked Dates** has a separate bin icon button to remove that blocked range (staged until **Save Changes**), while clicking the chip body continues to jump the calendar to that month.
  - **Whole-Number Price Scrolling:** Starting price and pricing package rate inputs use `step="1"` so mouse-wheel scrolling or spinner arrows increment/decrement by whole rupees instead of `0.01`.

---

## 2. Interaction Flow (Mermaid)

```mermaid
flowchart TD
    A["Owner Dashboard — Availability Calendar"] --> B["Read-only Mode (Default)"]
    B -- "Day click / drag / Quick Block / Bin icon" --> B2["Ignored / Disabled"]
    B -- "Month/Year select, Today, ← / →, Chip click" --> B3["Navigate Calendar View"]
    B -- "Click 'Edit availability'" --> C["Editing Mode"]
    C -- "Click/drag days, Quick Block, Bin icon" --> D["Stage Changes (Unsaved Changes badge)"]
    D -- "Click 'Cancel'" --> E["Discard Staged Changes -> Read-only"]
    D -- "Click 'Save Changes'" --> F["Sync to API -> Read-only"]
```

---

## 3. Detailed Changes by Layer

### 3.1 Shared `AvailabilityCalendar` & Price Stepper (`b8c92d5`)

- **`frontend/src/pages/OwnerRegister/calendar.jsx`:**
  - Replaced the static `Month Year` label in `AvailabilityCalendar` with **Select month** (`aria-label="Select month"`) and **Select year** (`aria-label="Select year"`, `todayYear - 1` through `todayYear + 3`, including `view.y` if navigated outside) `<select>` dropdowns.
  - Added a **Today** button (`aria-label="Jump to current date"`) anchored to `todayKey` (`f_availabilityServerToday` when valid, otherwise client today) that disables itself when already on the current month.
  - Retained **Previous month** (`←`) and **Next month** (`→`) buttons.
  - Updated `PricingTable` `Package rate` input from `step="0.01"` to `step="1"`.
- **`frontend/src/pages/OwnerRegister/steps.jsx` & `frontend/src/pages/NewBillboardListing/steps.jsx`:**
  - Updated `f_startPrice` (`Starting From Price (₹/Day)`) from `step="0.01"` to `step="1"` while preserving `validateAs="decimal"` and `maxDecimals(2)` validation.
- **`frontend/src/pages/OwnerRegister/OwnerRegister.css`:**
  - Added `.cal-selectors`, `.cal-select`, and `.cal-today-btn` styles (shared with `NewBillboardListing.css`).
- **`frontend/src/pages/OwnerRegister/widgets.test.jsx`:**
  - Added unit tests covering month/year dropdowns, `Today` jump/disabled state, and `←` / `→` arrows.

---

### 3.2 Owner Dashboard `CalendarPage` (`53e4cba` + follow-up)

- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`:**
  - **Read-only default & Edit mode:** Added `isEditing` state (`false` by default). Day clicks/drags (`handleDayClick`, `down`, `enter`), range `Apply`, and `Quick Block by Date Range` are disabled/ignored until **Edit availability** is clicked. Added `cancelEditing` to discard staged edits and exit edit mode, and reset `isEditing` on successful save or listing switch. Confirmed bookings (`CONFIRMED_BOOKING`) and active holds (`BOOKING_HOLD`) remain non-editable in both modes.
  - **Owner-Blocked Dates bin control:** Wrapped each `.cal-blocked-chip` in `.cal-blocked-row` with a sibling `.cal-blocked-del` bin icon button invoking `removeBlockedRange(r.startDate, r.endDate)` (disabled in read-only mode, staging removal in edit mode) while preserving jump-to-month on chip click.
  - **Month / Year / Today navigation:** Added **Select month**, **Select year**, and **Today** (`Jump to current date`, anchored to `serverToday`) controls in `.cal-toolbar` alongside the existing `←` / `→` arrow buttons.
- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.css`:**
  - Added `.cal-readonly .cal-day`, `.cal-blocked-row`, `.cal-blocked-del`, `.cal-select`, and `.cal-today-btn` styles.
- **`frontend/src/pages/OwnerDashboard/CalendarPage.test.jsx`:**
  - Updated editing/saving tests to enter edit mode via **Edit availability**, tightened `getByLabelText(/^to$/i)` on Quick Block, and added tests for read-only default + **Cancel**, **Owner-Blocked Dates** bin removal, and month/year/**Today** navigation.

---

## 4. Verification

| Suite | Command | Result |
| :--- | :--- | :--- |
| Frontend Registration & Listing Calendar | `npm test -- --run src/pages/OwnerRegister/widgets.test.jsx src/pages/OwnerRegister/OwnerRegister.test.jsx src/pages/OwnerRegister/OwnerRegister.scenarios.test.jsx src/pages/NewBillboardListing/NewBillboardListing.test.jsx` | **4 files, 128 passed** |
| Frontend Dashboard & Calendar | `npm test -- --run src/pages/OwnerDashboard/OwnerDashboard.test.jsx src/pages/OwnerDashboard/CalendarPage.test.jsx` | **2 files, 46 passed** |
