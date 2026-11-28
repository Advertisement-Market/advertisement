# Frontend Technical Document: Populate "My Listings" on Owner Overview with Top 3 Latest Listings

- **PR Link / Ticket:** #68
- **Author:** @vedant
- **Date:** 2026-11-28
- **Module / Package:** `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & Business Requirements

### 1.1 Problem Statement
The Billboard Owner Portal Overview dashboard (`/owners/dashboard`, tab `overview`) previously displayed a hardcoded mock array of listings (`BKC LED Screen`, `Andheri Flyover Hoarding`, `Powai IT Park LED`) under the "My Listings" card. Real inventory fetched from the backend API (`ownerListingApi.getListings()`) was only rendered when the owner navigated to the secondary "My Listings" tab (`?tab=listings`).

This resulted in:
1. Owners with newly created billboards seeing unrelated mock data on their primary landing dashboard.
2. Inconsistent metrics where the sidebar counter and KPI cards reflected real counts, while the "My Listings" summary table displayed static mock items.
3. Lack of error recovery: if listing retrieval failed, the Overview had no retry mechanism or dedicated alert banner.

### 1.2 User Impact & Solution Goals
- Connect the Overview dashboard directly to the parent's live `listings` state, rendering the **top 3 latest billboard listings** in strict descending chronological order (`createdAt` timestamp).
- Handle all inventory statuses (`ACTIVE`, `AVAILABLE`, `BOOKED`, `DRAFT`, `PENDING_APPROVAL`, `PENDING_VERIFICATION`, `SUSPENDED`, `REJECTED`) with accurate status badges matching portal designs.
- Provide accessible HTML semantics (`<button>` rows containing only inline phrasing content with CSS block display, and descriptive `aria-label`).
- Implement robust pricing hierarchy with Lakh and Crore rounding boundary handling (e.g. promoting `99,96,000` to `₹1Cr`, rounding `99,999.6` to `₹1L`, preserving `10Cr`).
- Implement location deduplication using word boundaries across spaces, commas, hyphens, and slashes (`MG Road-Pune`, `MG Road/Pune`) while escaping special characters.
- Guard against in-flight fetch race conditions and memory leaks upon unmount using monotonic sequence counters.
- Prevent destructive flashing on background refreshes by keeping existing listings visible when a refresh fails.

---

## 2. Technical Architecture & Component Flow

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Authenticated Owner
    participant Parent as OwnerDashboard Component
    participant Svc as ownerListingApi (Axios Client)
    participant View as Overview Component
    participant Sub as Listings Tab

    Owner->>Parent: Navigates to /owners/dashboard
    Parent->>Svc: getListings() [fetchSeqRef #1]
    Note over View: loading=true & listings=[] -> Render Skeleton (aria-busy)
    alt Initial Fetch Fails (500 / Network Error)
        Svc-->>Parent: Error Response
        Parent->>View: listingsError="Unable to load...", loading=false
        Note over View: Render role="alert" Error Banner + [Retry]
        Owner->>View: Clicks [Retry]
        View->>Parent: onRetryListings() [fetchSeqRef #2]
        Parent->>Svc: getListings()
    end
    Svc-->>Parent: 200 OK (List<BillboardListingDto>)
    Parent->>View: listings=[...], loading=false, listingsError=null
    View->>View: getRecentListings(listings, 3)
    Note over View: Render top 3 chronological listings
    Owner->>View: Clicks Listing Row / "Manage all →"
    View->>Sub: onNav('listings')
```

---

## 3. Implementation Details

### 3.1 Pure Formatting & Sorting Utilities (`ownerDashboardUtils.js`)
Extracted pure utility functions to ensure isolated testing and reuse:

1. **`getRecentListings(listings, limit = 3)`**:
   - Performs an immutable shallow clone (`[...listings]`) before sorting to avoid mutating parent props.
   - Normalizes `createdAt` timestamps with `Number.isNaN(time) ? 0 : time` to prevent comparator asymmetry with invalid dates.
   - Provides deterministic tiebreakers: numeric `id` descending when timestamps match, falling back to original array index for total sort stability.
   - Safe guards for `null`, `undefined`, empty arrays, and non-positive limits.

2. **`escapeRegExp(str)`**:
   - Escapes special RegExp metacharacters (`.*+?^${}()|[]\`) to protect regex evaluations when evaluating user-defined location names (e.g. `St. John's (East) [Sec-1]?`).

3. **`formatListingMeta(listing)`**:
   - Deduplicates city occurrences from landmarks using regex word boundaries: `(^|[\s,/-])city($|[\s,/-])`.
   - Prevents duplicate city output (e.g. `"BKC · Mumbai"` instead of `"BKC, Mumbai · Mumbai"`), while correctly preserving compound word names (e.g. `"Punewadi Flyover · Pune"`).
   - Prevents printing `null×null` if dimension fields are missing.

4. **`formatListingMonthlyPrice(listing)`**:
   - Priority hierarchy:
     1. Base Pricing Package: `listing.pricingPackages.find(p => p.isBase)` **only if** `rate > 0 && durationDays > 0`, normalized to 30 days (`Math.round((rate / durationDays) * 30)`).
     2. Daily Starting Price: `listing.startPrice * 30` when `startPrice > 0`. Supports numeric strings (e.g. `"1500"`).
     3. Fallback: Returns `"Price on request"` when missing, zero, or negative.
   - Boundary rounding and promotion:
     - Rounds before tier classification: `99,999.6` rounds to `1,00,000` and displays as `₹1L`.
     - Crore promotion: `99,96,000` rounds to `100.0L`, which promotes to `₹1Cr`.
     - Trailing zero precision: `parseFloat((val / 10000000).toFixed(2))` cleanly formats `10Cr` (without mistakenly stripping `10` into `1`), `1.05Cr`, and `1Cr`.

5. **`getListingStatusBadge(status)`**:
   - Case-insensitive status mapping:
     - `ACTIVE` / `AVAILABLE` ➔ `Available` (`.chip-available` green)
     - `BOOKED` ➔ `Booked` (`.chip-booked` soft red/pink matching visual specification)
     - `PENDING_APPROVAL` / `PENDING_VERIFICATION` / `UNDER_REVIEW` ➔ `Under Review` (`.chip-pending` yellow)
     - `DRAFT` ➔ `Draft` (`.chip-draft` neutral slate)
     - `SUSPENDED` / `REJECTED` ➔ `Unavailable` (`.chip-declined` muted)
     - Custom/Unknown ➔ Converts underscores to spaces and title-cases (`ON_HOLD` ➔ `On Hold`).

### 3.2 Parent Dashboard State, Race Condition Protection & Cleanup (`OwnerDashboard.jsx`)
- **Monotonic Sequence Ref (`fetchSeqRef`)**:
  - Incremented on every fetch trigger (`++fetchSeqRef.current`).
  - Responses are accepted only if `seq === fetchSeqRef.current`, discarding stale responses from overlapping requests where an older request resolves last.
- **Unmount Invalidation**:
  - Independent `useEffect` unmount cleanup sets `fetchSeqRef.current = -1`, ensuring in-flight promises resolving after unmount do not update state or cause memory leaks.
- **Resilient Background Refreshes**:
  - When `listings.length > 0`, failed background refreshes show a toast error notification but keep existing listings rendered, preventing unexpected UI flashing or empty state regressions.
- **Elimination of Mock Fallbacks**:
  - Removed `import.meta.env.DEV ? LISTINGS : []` dev fallback to ensure authentic backend data flow in all environments.

### 3.3 Visual Components, Styling & Accessibility (`OwnerDashboard.jsx`, `OwnerDashboard.css`)
- **Valid Button Phrasing Content**:
  - Changed `.listing-row` from `div` to `<button type="button" className="listing-row">`.
  - Switched internal block containers (`lr-info`, `lr-stats`, `lr-name`, `lr-meta`) to `<span>` elements with `display: block` in CSS to comply with W3C phrasing content standards for `<button>`.
- **Accessible Screen Reader Labels**:
  - Filtered clean `aria-label`: `[name, meta, price ? `${price}/month` : '', status.label].filter(Boolean).join(', ')`.
  - Native keyboard navigation with `Enter` and `Space`.
- **`ListingThumb` Component**:
  - Uses `failedUrl === coverPhotoUrl` state pattern to reset without triggering cascading `useEffect` re-renders.
  - Features `loading="lazy"` and `alt=""`, falling back gracefully to `<BillboardIcon>` on `onError`.
- **CSS Styling (`OwnerDashboard.css`)**:
  - Added `.chip-draft` (`background: #f1f5f9; color: #475569;`) and `.chip-neutral`.
  - Added button reset styling for `button.listing-row`.

---

## 4. Verification & Automated Test Coverage

| Test / Check | Test Suite / Command | Result | Verification Scope |
| :--- | :--- | :--- | :--- |
| **Formatting & Sorting Utilities** | `ownerDashboardUtils.test.js` | **Passed (29 tests)** | Strict date ordering, 4th/5th exclusion, NaN timestamp coercion, word-boundary city dedup across `/` and `-`, escapeRegExp, price hierarchy & ₹1L / ₹10Cr / ₹1Cr rounding boundaries, status chip mapping |
| **Owner Overview Integration Tests** | `OwnerDashboard.test.jsx` | **Passed (26 tests)** | Initial loading skeleton (`aria-busy`), error banner with retry, empty state CTA, top 3 chronological rendering, row button navigation, keyboard navigation (Enter key), image onError fallback, background refresh error preservation, overlapping request race condition guard, unmount during in-flight fetch |
| **Profile & Navigation Tests** | `OwnerDashboard.profile.test.jsx` | **Passed (6 tests)** | Account menu, profile navigation, and dropdown dismiss |
| **Availability Calendar Tests** | `CalendarPage.test.jsx` | **Passed (17 tests)** | Availability blocks, ETag synchronization, calendar interactions |
| **Full Dashboard Test Suite** | `npm test -- src/pages/OwnerDashboard/ --run` | **Passed (78 tests)** | 100% pass across all 4 test files |
| **Prettier Formatting** | `npm run format:check` | **Passed** | All matched files use Prettier code style |
| **ESLint Check** | `npm run lint` | **Passed (0 errors, 0 warnings)** | Clean linter run with zero warnings |
| **Production Build** | `npm run build` | **Passed** | Vite production bundle built cleanly in 664ms |
| **Documentation Compliance** | `python .github/scripts/validate-doc-content.py` | **Passed** | Verified documentation structure, links, and code fences |

---

## 5. File Changes Summary

- `docs/prs/PR-68-populate-owner-overview-my-listings.md`: Technical documentation for PR-68.
- `frontend/src/pages/OwnerDashboard/ownerDashboardUtils.js`: Extracted sorting, location deduplication, price formatting, and status mapping utilities.
- `frontend/src/pages/OwnerDashboard/ownerDashboardUtils.test.js`: 29 unit tests covering boundary pricing, Crore/Lakh formatting, tiebreakers, and regex edge cases.
- `frontend/src/pages/OwnerDashboard/OwnerDashboard.css`: Added styles for `.chip-draft`, `.chip-neutral`, `button.listing-row`, and phrasing block wrappers.
- `frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`: Plumbed `listings` and `listingsError` into `<Overview>`, integrated `ListingThumb`, monotonic `fetchSeqRef`, and phrasing content inside button rows.
- `frontend/src/pages/OwnerDashboard/OwnerDashboard.test.jsx`: Added 9 integration tests for Overview section covering edge cases, race conditions, keyboard accessibility, and image onError.
