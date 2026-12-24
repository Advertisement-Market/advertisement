# Frontend Technical Document: My Listings — Bigger Status Stepper, Compact Metrics Strip

- **PR Link / Ticket:** Advertisement-Market/advertisement#132
- **Related:** Advertisement-Market/advertisement#128 (lifecycle stepper introduced)
- **Branch:** `feat/listings-stepper-emphasis`
- **Date:** 2026-12-17
- **Module / Package:**
  - `frontend/src/pages/OwnerDashboard/OwnerDashboard.css`

---

## 1. Overview & Business Requirements

- **Goal:** Make the listing's **status** the visual focal point of each My Listings card, and stop the secondary metrics strip from competing with it.
- **User Impact:**
  - **Billboard Owners** see a noticeably larger **Draft → Pending → Active** stepper, so where a listing stands is readable at a glance.
  - The 4-item metrics strip (Profile views, Quote requests, Monthly rate, Owner rating) is now a quiet, compact line under the card, with its items evenly spread across the full card width (no dead space at the right).
  - Opening the **Action required** alert no longer shows a stray grey divider line cutting across above the red alert.
- **Scope:** CSS only. No markup, data, or behaviour changes; the stepper's accessible summary and icon + label pairing from #128 are unchanged.

---

## 2. Changes

### 2.1 Stepper — enlarged (`.lsx-*`)

| Property | Before | After |
| :--- | :--- | :--- |
| Dot (`.lsx-dot`) | 26 × 26 px, 1.5 px border | 38 × 38 px, 1.75 px border |
| Icon (`.lsx-dot svg`) | 15 px | 22 px |
| Label (`.lsx-label`) | 10.5 px | 12 px |
| Node width (`.lsx-node`) | 56 px, gap 4 px | 66 px, gap 5 px |
| Connector (`.lsx-bar`) | 18 px wide, top 12 px | 24 px wide, top 18 px |

The connector's `margin-top` is recomputed as `(dot height − bar height) / 2 = (38 − 2) / 2 = 18px` so it stays vertically centred on the larger dots.

### 2.2 Metrics strip — compact and evenly distributed (`.lcf-stats`)

- Each item is now a single inline line — bold value followed by a muted label — instead of a large stacked serif number over an uppercase caption.
- The strip keeps its **4 equal grid columns** (`repeat(4, 1fr)`), and each item is centred in its column. The items are therefore evenly distributed across the full card width with no leftover space; the existing 2-column mobile breakpoint is unchanged.
- Visual weight reduced: value 22 px → 13.5 px, label 10 px → 10.5 px (sentence case), padding 14 × 20 → 9 × 10 px, column dividers removed. `white-space: nowrap` keeps the value and the label each intact, and `flex-wrap: wrap` (row gap 1 px) lets the label drop below its value when a column is too narrow — for example a long monthly rate in the 4-column layout at 769–900 px beside the sidebar, or the 2-column layout at ~360 px — so the pair never overflows its grid track or gets clipped by `.listing-card-full { overflow: hidden }`.

### 2.3 Review alert — header divider hidden while open

```css
.lcf-header:has(+ .lcf-review-alert) {
  border-bottom: none;
}
```

The review alert renders directly after the card header, so the header's bottom border showed as a grey line above the alert. The rule drops that border only while the alert is in the DOM; when the alert is closed the normal header/strip divider is unchanged.

---

## 3. Verification

| Check | Result |
| :--- | :--- |
| `npm run format:check` | All files use Prettier code style |
| `npm run lint` | Clean |
| OwnerDashboard test suites (`vitest run src/pages/OwnerDashboard`) | 7 files, 118 / 118 pass |
| `npm run build` | Built successfully |
| Manual — running app, owner with 2 draft listings | Stepper renders at the new size; strip is a single compact row spread evenly across the card; with the alert open the header border computes to `0px`, with it closed it stays `1px` |

No tests assert on the strip's label text or the stepper's pixel sizes, so no test changes were needed.

---

## 4. Scope boundaries

- Markup in `OwnerDashboard.jsx` is untouched — the inline layout comes from turning each existing `.lcf-stat` into a flex row.
- The `:has()` selector is supported in all current evergreen browsers. In an older browser without it, the only effect is that the original divider stays visible above the alert (the previous behaviour).
