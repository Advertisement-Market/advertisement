# Frontend Technical Document: "Coming Soon" Tags for Placeholder Owner Dashboard Sections

- **PR Link / Ticket:** #122 (closes #113)
- **Author:** @AshuLaley
- **Date:** 2026-12-11
- **Module / Route:** `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & User Journey

- **User Persona:** Billboard Owner using the dashboard.
- **Problem:** The Quote Requests, Tender Board, and Analytics sections are still placeholder views backed by static demo data (demo quotes, a static tender list, demo analytics charts) and are not wired to real backend data. Owners could mistake them for live features.
- **User Flow (after this change):** The owner still opens any of the three sections normally, but a "Coming Soon" marker on the sidebar item and in the page header signals that the content is not final.
- **Key UX Objective:** Set expectations without blocking navigation, and keep the finished sections (Overview, My Listings, Availability Calendar, Profile) unmarked.

---

## 2. Component Hierarchy & Architecture

- **Modified Components:**
  - `PageHeader` (`OwnerDashboard.jsx`): gains an optional `comingSoon` prop that renders a "Coming Soon" badge next to the title.
  - The sidebar nav renderer (`OwnerDashboard.jsx`): shows a "Soon" pill for nav items flagged `comingSoon`.
  - `QuoteRequests`, `TenderBoard`, and `AnalyticsPage` page headers now pass `comingSoon`.
- **Data:** `data.jsx` `NAV` marks the `quotes`, `tenders`, and `analytics` items with `comingSoon: true`, and the demo quote count badge is removed from `quotes`.
- **Component Tree (Mermaid):**
  ```mermaid
  graph TD
      Dashboard[OwnerDashboard]
      Dashboard --> Sidebar[Sidebar nav - Soon pill when comingSoon]
      Dashboard --> Page[Active page]
      Page --> Header[PageHeader - Coming Soon badge when comingSoon]
  ```

---

## 3. State Management & Data Flow

- No new state is introduced. The `comingSoon` flag is static configuration: it lives on the `NAV` entries in `data.jsx` and is passed as a prop to `PageHeader` by the three page components. The sidebar reads `it.comingSoon` while mapping `NAV`.

---

## 4. API Integration & Network Handling

- **API Endpoints Consumed:** None. This is a presentation-only change; the three sections continue to use their existing demo data and no new requests are made.
- **Client Module:** No changes to API client modules.

---

## 5. UI Evidence & Visual Review

In the sidebar, Quote Requests, Tender Board, and Analytics each show an amber "Soon" pill; Overview, My Listings, Availability Calendar, and Profile show none. Opening any of the three sections shows a "Coming Soon" badge beside the page title while the section content still renders. A screenshot of the Quote Requests page is attached to PR #122.

| Breakpoint | Before | After |
| :--- | :--- | :--- |
| **Desktop (> 1024px)** | No status marker on the three sections | "Soon" pill in nav and "Coming Soon" header badge |
| **Tablet (768px - 1023px)** | No marker | Same markers, layout unchanged |
| **Mobile (< 768px)** | No marker | Same markers, layout unchanged |

---

## 6. Accessibility & Responsive Design

- [x] Keyboard navigation unchanged — the nav items are still buttons and remain focusable and activatable.
- [x] The badges are plain text ("Soon" / "Coming Soon"), so they are read by screen readers inline with the item or title.
- [x] Color contrast — the amber badge uses a dark brown text on a light amber background for legible contrast.
- [x] Mobile viewport — the badges are small inline pills and do not introduce horizontal overflow.

---

## 7. Verification & Testing Evidence

- **Automated Tests:** The `OwnerDashboard` test suites pass (95 tests). Prettier `format:check` and ESLint are clean on the modified files.
- **Manual Verification Steps:**
  1. Run the frontend dev server and open `http://localhost:5173/owners/dashboard`.
  2. Confirm the sidebar shows "Soon" on Quote Requests, Tender Board, and Analytics only.
  3. Open each of those sections and confirm the "Coming Soon" header badge and that the page content still renders.
  4. Confirm Overview, My Listings, Availability Calendar, and Profile have no marker.
- **Console / Network Check:** No new console errors or network requests introduced by this change.
