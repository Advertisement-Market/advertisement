# Frontend Technical Document: Pricing Packages Row Delete — Bin Icon & Always-Visible Action

- **PR Link / Ticket:** #124 (closes #103)
- **Author:** @AshuLaley
- **Date:** 2026-12-12
- **Module / Route:** `frontend/src/pages/OwnerRegister` (shared `PricingTable`, used by `/owners/register` and `/owners/listings/new` + edit)

---

## 1. Overview & User Journey

- **User Persona:** Billboard Owner defining pricing packages during registration or when creating/editing a listing.
- **Problem:** The Pricing Packages table lets the owner keep a non-deletable base row (row 1) and add removable rows. Two issues remained: the remove control rendered as a plain "×" rather than a recognizable delete icon, and it lived in the right-most column, so on a narrow container the table scrolled horizontally and the control was pushed off-screen.
- **User Flow (after this change):** The owner sees a clear trash/bin icon on each removable row. The delete control is always visible — it no longer disappears when the table is narrow.
- **Key UX Objective:** Make the delete affordance obvious and reachable at every viewport width without horizontal scrolling hiding it.

---

## 2. Component Hierarchy & Architecture

- **Modified Component:** `PricingTable` (`OwnerRegister/calendar.jsx`). The remove control's "×" SVG is swapped for a trash/bin SVG, and the per-row layout gains a dedicated action column.
- **Shared usage:** `PricingTable` is rendered by both the owner registration wizard and the New/Edit Billboard Listing form, so the fix applies to all of them from one place.
- **Layout (Mermaid):**
  ```mermaid
  graph LR
      Row[Pricing row] --> Duration[Duration]
      Row --> Rate[Rate]
      Row --> Discount[Discount vs Base]
      Row --> Notes[Notes]
      Row --> Action[Action - sticky right]
  ```

---

## 3. State Management & Data Flow

- No state or data-flow changes. `handleRemovePackage`, `handleAddPackage`, and the per-row update handlers are unchanged. This is a presentation-only change: the delete button still calls `handleRemovePackage(pkg.id)`, and the base row still renders no delete control.

---

## 4. API Integration & Network Handling

- **API Endpoints Consumed:** None. The pricing packages are held in the registration/listing draft state and submitted with the rest of the form elsewhere; this change does not touch any request or client module.

---

## 5. UI Evidence & Visual Review

At desktop width the full row — Duration, Rate, Discount vs Base, Notes, and the delete action — fits with no horizontal scroll. On a narrow container the table may scroll horizontally, but the action column is pinned to the right edge (`position: sticky; right: 0`) so the bin icon stays fully visible. Screenshots of both states are attached to PR #124.

| Breakpoint | Before | After |
| :--- | :--- | :--- |
| **Desktop (> 1024px)** | "×" control, row could overflow | Bin icon; all columns fit, no scroll |
| **Tablet (768px - 1023px)** | Control could be scrolled off | Fits without horizontal scroll |
| **Mobile (< 768px)** | Control pushed off-screen by scroll | Table may scroll, but bin icon stays pinned and visible |

---

## 6. Accessibility & Responsive Design

- [x] The delete control remains a real `<button>` with `aria-label="Remove package"` and a `title` tooltip.
- [x] Keyboard focus and activation are unchanged.
- [x] The action column header is marked `aria-hidden` (decorative spacer) so screen readers are not given an empty column label.
- [x] Responsive: the grid columns were trimmed and the oversized `600px` min-width corrected to `584px` — the exact sum of the five track minimums (150 + 84 + 96 + 130 + 40), the four 12px gaps, and the 36px horizontal padding — applied identically to both `.pricing-table-header` and `.pricing-table-row` so their columns stay aligned and no spurious 584–599px horizontal scroll band appears; the sticky action column guarantees the control is reachable even when the table does scroll on very narrow containers.

---

## 7. Verification & Testing Evidence

- **Automated Tests:** `OwnerRegister` and `NewBillboardListing` suites pass (128 tests). Prettier `format:check` and ESLint are clean on the modified files.
- **Manual Verification Steps:**
  1. Open the Pricing Packages table (owner registration pricing step, or the New Billboard Listing form).
  2. Confirm removable rows show a trash/bin icon and the base row shows none.
  3. At a wide viewport, confirm the whole row fits with no horizontal scrollbar.
  4. Narrow the viewport until the table scrolls horizontally and confirm the bin icon stays pinned to the right and clickable.
- **Console / Network Check:** No new console errors and no network requests are introduced by this change.
