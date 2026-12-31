# Frontend Technical Document: Browse Billboards — Filter Panel and Card Fixes

- **PR Link / Ticket:** Advertisement-Market/advertisement#152
- **Branch:** `fix/browse-filters-and-card-badges`
- **Author:** @AshuLaley
- **Date:** 2027-01-01
- **Module / Route:** `frontend/src/pages/Browse` (`/browse`)

---

## 1. Overview

Four usability fixes on the public Browse Billboards page:

| # | Problem | Result |
| :--- | :--- | :--- |
| 1 | The Availability section showed the text "Available only" with no visible control. | A single "Availability" row with a checkbox. |
| 2 | The save (heart) button covered the "Available" / "Booked" badge on every card. | Heart in the top-right corner, badge below it. |
| 3 | The filter panel always took 268px of the page width. | The panel collapses to a 56px rail and expands again. |
| 4 | The monthly budget inputs accepted negative amounts. | Only whole, non-negative amounts can be entered. |

---

## 2. Changes

### 2.1 Availability checkbox

- **Root cause:** the markup used the class `filter-toggle`, but the stylesheet defined `toggle-switch`. The switch therefore rendered at 0 × 0 pixels and could not be seen or clicked.
- It is replaced by a native checkbox inside a `<label>`, so it works with the keyboard and screen readers.
- **Unticked (default):** available and booked billboards are listed. **Ticked:** only available billboards are listed, and the existing "Available only" chip appears above the results.
- The unused `toggle-switch` styles are removed.

### 2.2 Card badges

- `.save-btn` moves to the top-right corner. `.card-status` moves directly below it.
- The change is CSS only and applies to the grid and list views.

### 2.3 Collapsible filter panel

- A button in the panel header toggles `filtersOpen`. It exposes `aria-expanded`, `aria-controls` and a label that changes between "Collapse filters" and "Expand filters".
- Filter values live in the page component, so collapsing the panel keeps the active filters and the results.
- The panel starts expanded, and its state is not stored between visits.

### 2.4 Monthly budget inputs

- The Budget dropdown and the filter panel each had their own copy of the two inputs. Both now use one `BudgetInputs` component.
- The inputs change from `type="number"` to `type="text"` with `inputMode="numeric"`, and `toRupees` keeps digits only. A sign or an exponent cannot be entered, and pasted amounts such as `1,00,000` are read correctly.
- The browser's step arrows, which could step below zero, are no longer shown.

---

## 3. API Integration

None. `/browse` still renders the sample listings in `browseData.js`; connecting it to the live search API is tracked in Advertisement-Market/advertisement#98.

---

## 4. Verification

| Check | Result |
| :--- | :--- |
| New `Browse.test.jsx` | 10 / 10 pass: availability on, off and reset; collapse and expand with filters kept; budget sanitising in all four inputs; budget filtering |
| Full frontend suite (`npm run test`) | 43 files, 534 / 534 pass |
| `npm run lint` / `npm run format:check` / `npm run build` | Clean |
| Manual, 1440px | Ticking Availability changes 12 listings to 10; typing `-300000` as the minimum gives `300000`; badge and heart are both visible in grid and list views; results widen when the panel is collapsed |
| Manual, 900px and 375px | Single-column layout is unaffected by a collapsed panel; badge and heart are both visible |

---

## 5. Known limitations

- The filter panel is hidden at widths of 1024px and below, as before. The Availability, Traffic Zone and Quick Tags filters are therefore not reachable on tablets and phones.
