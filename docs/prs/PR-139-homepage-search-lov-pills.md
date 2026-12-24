# Frontend Technical Document: HomePage Hero Search — LOV Billboard Types, Price Parameters & Quick-Filter Pills

- **PR Link / Ticket:** Advertisement-Market/advertisement#139
- **Part of:** Advertisement-Market/advertisement#98 (parent epic Advertisement-Market/advertisement#95)
- **Branch:** `feat/homepage-search-lov-pills`
- **Date:** 2026-12-21
- **Module / Package:**
  - `frontend/src/pages/Landing/sections/Hero.jsx`
  - `frontend/src/pages/Landing/sections/searchOptions.jsx`
  - `frontend/src/features/lov/lovApi.js` (new)
  - `frontend/src/features/billboard/billboardTypes.js` (new; moved from `OwnerDashboard/data.jsx`)
  - `frontend/src/pages/OwnerDashboard/data.jsx` (re-export only)
  - `frontend/src/pages/Landing/sections/heroSearch.test.jsx` (new)

---

## 1. Overview & Business Requirements

- **Goal:** The HomePage hero search sent values the backend does not understand. This PR is the frontend-only "search funnel" slice of issue #98. It fixes what the hero sends; making `/browse` read those parameters needs the public billboard search API and ships later.
- **Problems fixed:**
  - The "Billboard Type" dropdown used display labels (`'LED Digital'`) as values, offered **"Building Wrap"** (not a backend `BillboardType`), and was missing **Kiosk** and **Digital Screen**.
  - The budget dropdown sent opaque labels (`budget=Under ₹50K`). The top band, "₹1 Crore+", also left ₹50L–₹1Cr uncovered.
  - The quick pills sent `type=Highway` (Highway is a *traffic type*) and `tier=Premium` (no such field).
- **Out of scope (remaining #98 work):** city suggestions from active listings (`GET /api/billboards/cities`) and wiring `/browse` to read URL params and call the live search API (`GET /api/billboards`). Both need backend endpoints that do not exist yet.

---

## 2. Changes

### 2.1 Billboard type dropdown from the LOV

- New `lovApi.getBillboardTypes(config)` wraps the existing public `GET /api/lov/billboard-types`. It accepts `{ signal }`, so the request is cancelled on unmount.
- `Hero.jsx` fetches the LOV once on mount and builds options with `buildBillboardTypeOptions(types)`. Each option's **value is the canonical code** (`LED_DIGITAL`, `KIOSK`, …) and its label comes from the LOV.
- Until the LOV responds, and if it fails, the dropdown shows `BILLBOARD_TYPE_OPTIONS`, built from the shared `DEFAULT_BILLBOARD_TYPES`. Search never blocks on the lookup.
- Icons are keyed by code (new icons for Kiosk and Digital Screen). An unknown future code falls back to the generic grid icon.
- `DEFAULT_BILLBOARD_TYPES` moved to `features/billboard/billboardTypes.js`, the shared module #96 plans, so the HomePage does not import from `OwnerDashboard`. `OwnerDashboard/data.jsx` re-exports it, so existing imports and tests are unchanged.

### 2.2 Budget → `minPrice` / `maxPrice`

Each budget option now carries a machine-readable range, and `budgetToPriceRange(value)` turns it into URL params:

| Option | Value | Params sent |
| :--- | :--- | :--- |
| Any budget | `''` | (none) |
| Under ₹50K | `0-50000` | `maxPrice=50000` |
| ₹50K – ₹2L | `50000-200000` | `minPrice=50000&maxPrice=200000` |
| ₹2L – ₹10L | `200000-1000000` | `minPrice=200000&maxPrice=1000000` |
| ₹10L – ₹50L | `1000000-5000000` | `minPrice=1000000&maxPrice=5000000` |
| ₹50L+ (was "₹1 Crore+") | `5000000-` | `minPrice=5000000` |

### 2.3 Quick pills

| Pill | Before | After |
| :--- | :--- | :--- |
| LED Digital | `?type=LED Digital` | `?type=LED_DIGITAL` |
| Highway | `?type=Highway` | `?trafficType=HIGHWAY` |
| Premium | `?tier=Premium` (non-existent field) | replaced by **Unipole** → `?type=UNIPOLE` |

The city pills (Mumbai / Delhi NCR / Bengaluru) are unchanged until active-city data exists.

---

## 3. Verification

| Check | Result |
| :--- | :--- |
| New `heroSearch.test.jsx` | 12 / 12 pass: LOV options, failure fallback, no Building Wrap, search URL, empty search, pills, `budgetToPriceRange`, unknown-code icon fallback |
| Full frontend suite (`npm run test:coverage`) | 34 files, 457 / 457 pass |
| `npm run format:check` / `npm run lint` | Clean |
| `npm run build` | Built successfully |
| Combined with PR #138 (also edits `Hero.jsx`) | Merges with no conflicts; both Landing test files pass together (24 / 24) |
| Manual — running app + backend | Dropdown follows the live LOV order (Static Hoarding first) and lists Kiosk, Digital Screen and Other. Searching Pune + Kiosk + ₹50K–₹2L navigates to `/browse?city=Pune&type=KIOSK&minPrice=50000&maxPrice=200000`. Pills link to `type=LED_DIGITAL`, `trafficType=HIGHWAY`, `type=UNIPOLE`. |

---

## 4. Known limitations

- `/browse` still ignores URL parameters and renders its static mock list, which still includes "Building Wrap". The hero now sends correct parameters, ready for the `/browse` rewrite in the remaining #98 work.
- The type dropdown opens **upward** with no max-height; that layout is unchanged. With 9 options instead of 7 it is about two rows taller. At the hero's normal position every option is visible, but if the page is scrolled until the search box is near the top, the top rows can sit under the sticky navbar. A max-height or flip-down behaviour for `SearchSelect` would fix this and is left as a follow-up.
