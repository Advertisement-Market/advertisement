# Frontend Technical Document: Owner Dashboard Overview and My Listings

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | [OwnerDashboard](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx) · Overview and Listings |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Owner Dashboard Overview and My Listings](../functional/owner-dashboard-and-my-listings.md) |
| Linked Backend Technical Doc | [Owner Dashboard Overview and My Listings](../backend/owner-dashboard-backend.md) |
| Related ADRs / PRs | [#68](../prs/PR-68-populate-owner-overview-my-listings.md) · [#127](../prs/PR-127-owner-onboarding-real-state.md) · [#128](../prs/PR-128-listing-status-stepper.md) · [#123](../prs/PR-123-persistent-listing-alerts-and-form-ux-fixes.md) |

## 2. Purpose & Ownership Boundaries

`OwnerDashboard` keeps one inventory in memory. `Overview` derives a short list and loads account progress separately. `Listings` filters the same inventory and dispatches actions. The editor owns changes to a billboard's fields and media.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page Component | Auth / Role Guard | Description |
| --- | --- | --- | --- |
| `/owners/dashboard` | OwnerDashboard → Overview | OWNER | Default for missing or unrecognised tabs |
| `/owners/dashboard?tab=listings` | OwnerDashboard → Listings | OWNER | Full inventory |

[AppRoutes](../../frontend/src/router/AppRoutes.jsx) also guards the editor. Add opens `/owners/listings/new`. Edit, Continue, Edit & Fix and Edit & Resubmit navigate to `/owners/listings/{id}/edit` with `state: { listing }`. The callback passes no step number. A recent row opens My Listings without selecting a card.

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["OwnerDashboard"] --> B["Sidebar and Topbar"]
    A --> C{"Selected tab"}
    C -->|Overview| D["Overview"]
    D --> E["Setup checklist"]
    D --> F["Recent rows and ListingThumb"]
    C -->|Listings| G["Listings"]
    G --> H["ListingStatusStepper"]
    G -->|Delete selection| I["Dashboard opens DeleteListingModal"]
```

## 4. Key Components, Hooks & Utilities

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| --- | --- | --- | --- |
| `OwnerDashboard.jsx` | Page | Loads rows, tracks errors, submits and deletes | `user`, `refreshKey`, `fetchSeqRef` |
| [ownerDashboardUtils.js](../../frontend/src/pages/OwnerDashboard/ownerDashboardUtils.js) | Helpers | Sort a copy, map badge and choose lifecycle action | `getRecentListings(listings, 3)`, `getListingLifecycle(status)` |
| [ListingStatusStepper](../../frontend/src/pages/OwnerDashboard/ListingStatusStepper.jsx) | Component | Shows stages using the same lifecycle model as actions | `status` |
| [billboardFormatters.js](../../frontend/src/features/billboard/billboardFormatters.js) | Helpers | Format metadata and the monthly rate | `pricingPackages`, `startPrice` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | String | Empty | [apiClient.js](../../frontend/src/lib/apiClient.js) | Base for relative requests |
| `VALID_TABS`, `ONBOARD_STEPS` | Arrays | [data.jsx](../../frontend/src/pages/OwnerDashboard/data.jsx) | Dashboard | Allowed tabs and actions keyed by server flags |
| `ad_basket_review_errors_<userId>` | JSON map | Empty | sessionStorage | Draft messages by listing ID, with an anon fallback |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

`useAuth` supplies the user. `useToast` reports request outcomes. `Overview` receives rows, loading, error, retry, add and navigation callbacks. `Listings` receives rows, loading, actions and per-listing review errors. The parent passes its inventory error only to Overview. `nav` replaces the current history entry, preserves unrelated query parameters and removes `tab` for Overview.

### 6.2 API Endpoints Consumed

| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| --- | --- | --- | --- |
| `GET /api/owner/listings` | [ownerListingApi](../../frontend/src/features/owner/ownerListingApi.js).getListings | Load all cards | Unwraps the array. Non-array data becomes an empty list. |
| `GET /api/owner/onboarding` | [ownerProfileApi](../../frontend/src/features/owner/ownerProfileApi.js).getOnboardingStatus | Setup | Five flags plus completed and total counts |
| `POST /api/owner/listings/{id}/submit` | submitListing | Submit a draft | No body. On success refetch inventory instead of merging the returned row. |
| `DELETE /api/owner/listings/{id}` | deleteListing | Confirm deletion | No body. On 204 clear the alert and refetch. |

## 7. State Management, Data Flow & Form Validation

- The inventory effect depends on `user`, `refreshKey` and `showToast`. An active flag and a sequence comparison discard stale results. Retry increments the key. The checklist has its own effect on `user`. Refreshing inventory alone does not reload it.
- Recent rows sort by descending creation time, descending numeric ID on ties, then original order. Invalid times use zero. Pricing prefers an explicit price, then a valid base package rate divided by its duration in days times 30, then positive `startPrice`, then “Price on request”.
- The full list combines a case-insensitive substring search across name, first address line, city, type, formatted type and metadata with a raw status comparison. Filters reset when Listings unmounts.
- `getDayPhotoCount` counts DAY_PHOTO entries. Only when media is not an array does a cover stand in for two. A warning leaves Submit enabled. `submittingReviewId` guards the current card. Failure saves the message and action hint. Dismissal removes the message. A refresh prunes resolved photo warnings and errors for returned non-drafts.

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI Behavior |
| --- | --- | --- |
| Loading | First inventory read | Overview marks the region busy. Listings shows a loading message. |
| Empty | No rows or no matches | Only an empty inventory offers the first-listing action. |
| Load failed | Request rejects | Toast plus Overview retry if no rows. Existing rows survive a failed refresh. A failed setup request hides the checklist. |
| Submission failed | Draft rejected by API | Toast and inline Edit & Fix. Action required toggles details. Storage failures are ignored. |
| Delete failed | Parent catches rejection | Error toast. The handler resolves after the catch, so the confirmation can close even on failure. |
| Access denied | Unauthenticated or wrong role | Route guard redirects. The shared client handles eligible 401 retries. A 403 reaches the error handler. |

## 9. Security, Accessibility & Performance

The server checks ownership. Recent rows are buttons with spoken labels. Actionable setup steps accept Enter and Space. The stepper exposes a single status summary. `useMemo` limits repeated sorting. Overview falls back to an icon on image failure. Full cards choose the icon only when the URL is absent.

## 10. Dependencies

React, React Router, the shared Axios client, authentication and toast contexts. The [Profile tab](owner-profile-frontend.md) shares the page. An auth user object change can trigger another inventory fetch.

## 11. Known Limitations, Trade-offs & Technical Debt

`listings.length` drives both the sidebar and Active Listings. The “All verified” text is fixed. The badge helper displays ACTIVE as Available, while the selector compares `active` with `available`. Booked is also absent from the server lifecycle enum. Neither filter queries calendar dates. Boost only shows a toast. Revenue and quote samples come from local data.

## 12. Local Testing & Verification

From `frontend/` run the focused Vitest suites.

```sh
npm test -- src/pages/OwnerDashboard/OwnerDashboard.test.jsx src/pages/OwnerDashboard/OwnerDashboard.onboarding.test.jsx src/pages/OwnerDashboard/ownerDashboardUtils.test.js src/pages/OwnerDashboard/ListingStatusStepper.test.jsx src/features/owner/ownerListingApi.test.js
```

[Dashboard tests](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.test.jsx) exercise navigation, recent ordering, retries and draft alerts with mocked requests. [Onboarding tests](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.onboarding.test.jsx) cover progress, navigation, completion and dismissal. The utility and stepper suites cover state mapping and labels. The client suite checks list and delete calls. To reproduce the filter issue, load an ACTIVE row and compare All Status with Available. Suite execution is pending.
