# Frontend Technical Document: HomePage "Featured This Week" — Live Billboard Listings

- **PR Link / Ticket:** Advertisement-Market/advertisement#146
- **Part of:** Advertisement-Market/advertisement#96 (parent epic Advertisement-Market/advertisement#95)
- **Depends on:** Advertisement-Market/advertisement#141 (`GET /api/billboards/featured`)
- **Branch:** `feat/homepage-featured-live`
- **Date:** 2026-12-23
- **Module / Package:**
  - `frontend/src/pages/Landing/sections/Featured.jsx`
  - `frontend/src/pages/Landing/Landing.css`
  - `frontend/src/features/billboard/publicBillboardApi.js` (new)
  - `frontend/src/features/billboard/billboardFormatters.js` (new; moved from `OwnerDashboard`)
  - `frontend/src/features/billboard/billboardTypes.js` (new; identical to the copy in #139)
  - `frontend/src/pages/OwnerDashboard/data.jsx`, `ownerDashboardUtils.js` (re-exports only)
  - `frontend/src/data/landing.js` (`FEATURED_LISTINGS` mock removed)
  - `frontend/README.md`

---

## 1. Overview & Business Requirements

- **Goal:** The HomePage "Featured This Week" section rendered four hardcoded listings from `data/landing.js`. Visitors saw billboards, prices and availability that did not exist. This PR is the frontend slice of issue #96. The section now renders real ACTIVE listings from the public showcase API added in #141.
- **Ordering:** The backend controls ordering. Admin-featured listings come first, then the newest ACTIVE listings fill the remaining slots. The HomePage requests 4.
- **No placeholder fallback:** If there are no live listings, or the request fails, the section says so. It never shows sample data as if it were real.
- **Out of scope (remaining #96 work):** the admin UI that toggles the featured flag. The endpoint `PATCH /api/admin/listings/{id}/featured` exists in #141, but there is no admin console in the frontend yet.

---

## 2. Changes

### 2.1 Shared billboard module (`features/billboard`)

- `formatBillboardType`, `formatListingMeta`, `formatListingMonthlyPrice` and `escapeRegExp` moved from the Owner Dashboard into `billboardFormatters.js`, so the public HomePage does not import from a dashboard page. `OwnerDashboard/data.jsx` and `ownerDashboardUtils.js` re-export them, so existing imports and tests are unchanged.
- New `getListingVisualMeta(listing)` derives the card illustration and badges from listing data only:

| Listing data | Illustration | Badge |
| :--- | :--- | :--- |
| `featured: true` | — | **Featured** (always first) |
| Type `LED_DIGITAL` or `DIGITAL_SCREEN` | LED | **Digital** |
| Traffic `HIGHWAY`, or type `UNIPOLE` | Highway | **Highway** (traffic `HIGHWAY` only) |
| Traffic `COMMERCIAL_ZONE` | — | **Commercial** |
| Type `GANTRY` | Metro | — |
| Anything else | City | — |

- `publicBillboardApi.getFeatured({ limit }, config)` wraps `GET /api/billboards/featured`. It accepts `{ signal }`, so the request is cancelled on unmount.
- `billboardTypes.js` is byte-identical to the file introduced in #139, so the two branches merge cleanly in either order.

### 2.2 `Featured.jsx`

| State | Rendering |
| :--- | :--- |
| Loading | Four skeleton cards; the grid has `aria-busy="true"` |
| Ready, with listings | One card per listing (see below) |
| Ready, empty | "No billboards are live yet — new listings appear here once approved." plus a CTA: **List your billboard** (visitors) or **Add a new billboard** (signed-in owners) |
| Error | The API error message in a `role="alert"` box with a **Retry** button that refetches |
| Cancelled (unmount) | Ignored, so no error flashes during navigation |

Each card shows:

- **Media:** the owner's cover photo (`coverPhotoUrl`). If there is no photo, or it fails to load, the illustration from §2.1 is shown instead.
- **Status pill:** **Available** or **Booked**, from `availableToday`.
- **Text:** city and landmark, name, and size and type (for example `48 × 24 ft · LED Digital`).
- **Price:** the monthly price, using the same formatter as the Owner Dashboard (`₹3.2L`, `₹95,000`).
- **Link:** the whole card links to `/browse?listingId=<id>`.

**Get Quote** depends on the visitor's role. It stops the click from also following the card link.

| Visitor | Action |
| :--- | :--- |
| Anonymous | Opens the registration modal |
| Advertiser | Goes to `/advertisers/dashboard?tab=browse-dash&listingId=<id>` |
| Owner / Agency | Toast: "Quotes are requested from an Advertiser account." |
| Signed in, no role yet | Opens the advertiser registration gate |

### 2.3 Styles

`Landing.css` adds the skeleton shimmer, the cover-photo fit, and the empty and error state boxes. All rules are scoped under `.landing-page`. The shimmer animation is disabled under `prefers-reduced-motion`.

---

## 3. Verification

| Check | Result |
| :--- | :--- |
| `Featured.test.jsx` (new) | 13 / 13 pass: request shape and abort signal, skeletons, live data rendering, card links, cover photo and broken-image fallback, empty state per role, error and Retry, cancelled request, all four Get Quote paths |
| `billboardFormatters.test.js` (new) | 10 / 10 pass: `formatBillboardType` (6 cases, including `OTHER` with free text and unknown codes) and `getListingVisualMeta` illustration and badge mapping (4) |
| `npm run format:check` / `npm run lint` / `npm run build` | Clean / clean / built successfully; the built CSS contains `@media (prefers-reduced-motion: reduce) { .landing-page .lc-skel { animation: none } }` |
| Full frontend suite on `master` + #141 + this branch | 39 files, 496 / 496 pass |
| Owner Dashboard tests (formatters moved) | Unchanged and passing through the re-exports |
| Manual — backend from `master` + #141 with 4 seeded ACTIVE listings | The admin-featured LED listing appears first with a **Featured** badge, then the rest newest-first. A listing with a confirmed booking covering today shows **Booked**. Prices show as `₹3.2L`, `₹2.4L`, `₹95,000` and `₹1.9L`. With the backend stopped, the error box and Retry appear, and nothing falls back to sample data. |

Screenshots (desktop and mobile) are attached to the pull request.

---

## 4. Deployment Notes

- **Merge order:** merge #141 first. Without the endpoint, this section shows its error state, which is safe but not useful.
- **Migration numbering:** #141's migration was renumbered from `V14` to `V16` while preparing this PR, because `master` now ships `V14` (#144) and `V15` (#145). Duplicate versions stop Flyway at startup. Anyone who already built #141 locally needs `mvn clean` so that the stale `V14` copy in `target/classes` is removed.
