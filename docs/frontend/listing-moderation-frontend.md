# Frontend Technical Document: Listing Submission, Verification and Moderation

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | [NewBillboardListing](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx) · Review and resubmission |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Listing Submission, Verification and Moderation](../functional/listing-submission-and-moderation.md) |
| Linked Backend Technical Doc | [Listing Submission, Verification and Moderation](../backend/listing-moderation-backend.md) |
| Related ADRs / PRs | [#39](../prs/PR-39-owner-billboard-media-pipeline.md) · [#56](../prs/PR-56-listing-submit-auth-error-propagation.md) · [#123](../prs/PR-123-persistent-listing-alerts-and-form-ux-fixes.md) · [#128](../prs/PR-128-listing-status-stepper.md) |

## 2. Purpose & Ownership Boundaries

The owner can request review from three places. The first-listing registration flow, the listing editor and the dashboard each decide when to call the same submit endpoint. Trace the caller first when an owner reports that saving did not change the status.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page Component | Auth / Role Guard | Description |
| --- | --- | --- | --- |
| `/owners/register` | [OwnerRegister](../../frontend/src/pages/OwnerRegister/OwnerRegister.jsx) | Registration or onboarding | Attempt submission after saving the first listing and photos |
| `/owners/listings/new` and `/owners/listings/:id/edit` | [NewBillboardListing](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx) | OWNER | Decide whether to submit after saving |
| `/owners/dashboard?tab=listings` | [OwnerDashboard](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx) | OWNER | Read status, act on drafts and inspect reasons |
| `/dev/review` | [DevReviewPage](../../frontend/src/pages/DevReview/DevReviewPage.jsx) | Build gate in AppRoutes | Temporary console with separate API |

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["OwnerRegister"] -->|After uploads| D["ownerListingApi.submitListing"]
    B["ListingStep3"] --> C{"Submit after save?"}
    C -->|Yes| D
    C -->|No| E["Finish draft or edit"]
    F["Listings draft card"] --> G["handleSubmitForReview"]
    G --> D
    D --> H{"Request succeeded?"}
    H -->|Dashboard success| I["Refresh listings and stepper"]
    H -->|Failed| J["Show recovery for this caller"]
    H -->|Wizard success| K["Success screen"]
```

## 4. Key Components, Hooks & Utilities

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| --- | --- | --- | --- |
| `runMediaSyncAndSubmit` | Registration handler | Check the day-photo count after uploads | `listingId`, `dayPhotoCount` |
| [ListingStep3](../../frontend/src/pages/NewBillboardListing/steps.jsx) | Editor | Draft checkbox, surviving photo count, warning on live media changes | `f_submitForReview`, `f_stagedDeleteIds` |
| `OwnerDashboard` and `Listings` | Page and cards | Submit, refresh and retain per-row failures | `submittingReviewId`, `reviewErrors` |
| [ownerDashboardUtils](../../frontend/src/pages/OwnerDashboard/ownerDashboardUtils.js) | Helpers | Map raw statuses to badges and next actions | `getListingLifecycle`, `getListingStatusBadge` |
| [ListingStatusStepper](../../frontend/src/pages/OwnerDashboard/ListingStatusStepper.jsx) | Component | Display stages and error outcomes | `status` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `f_submitForReview` | Boolean | Falsy when absent | ListingStep3 | Explicit submission on a draft edit |
| `ad_basket_review_errors_<userId>` | JSON map | Empty | sessionStorage | Dashboard guidance by listing ID |
| `DEV` or `VITE_DEV_REVIEW_ENABLED` | Build flag | DEV or literal string true | [AppRoutes](../../frontend/src/router/AppRoutes.jsx) | Include temporary review page when enabled |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

`RegisterProvider` invokes the page handler. A thrown submission error prevents its submitted state. Registration can instead complete the account and retain a partial failure. The dashboard passes `onSubmitForReview`, `submittingId`, review errors and dismissal callbacks to Listings. Auth and toast contexts provide the current user and feedback.

### 6.2 API Endpoints Consumed

| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| --- | --- | --- | --- |
| `POST /api/owner/listings/{id}/submit` | [ownerListingApi.submitListing](../../frontend/src/features/owner/ownerListingApi.js) | Request review | No body, resolves to the returned listing DTO |
| `GET /api/owner/listings` | getListings | Reload after dashboard success | Inspect status, rejectionReason and suspensionReason |
| `GET /api/dev/review/billboards` | [devReviewApi.listBillboards](../../frontend/src/features/dev/devReviewApi.js) | Development list | Optional status filter |
| `PATCH /api/dev/review/billboards/{id}` | updateBillboard | Development action | Status, reason or featured values |

The temporary page prompts for a rejection or suspension reason. It uses the development wrapper. Production [admin actions](../backend/listing-moderation-backend.md) use distinct endpoints.

## 7. State Management, Data Flow & Form Validation

| Caller or initial status | Decision after saving |
| --- | --- |
| Registration | A successful nonempty upload plan with at least two daylight photos triggers submit. Missing initial ID and partial failure use separate recovery states. |
| New listing | Explicit Save as Draft or fewer than two photos skips submit. Otherwise create, sync and submit. |
| Existing DRAFT | Unchecked saves progress. Checked requires two surviving day photos and submits after other changes. |
| Existing REJECTED | Capture prior status, PATCH, finish file and calendar work, then submit. The PATCH itself returns the record to draft. |
| Existing ACTIVE | No explicit submit. File inserts and deletes can independently change status on the server. |
| Dashboard draft | Send immediately, guard the current ID and refetch on success. |

The editor excludes staged removals when validating existing files. See [upload batching](billboard-media-frontend.md) and [save order](billboard-listing-frontend.md).

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI Behavior |
| --- | --- | --- |
| Incomplete draft | Fewer than two surviving day photos | Editor disables checked submission. Dashboard offers Action required and still permits a server attempt. |
| Submitting | Current row matches tracked ID | Disable that submit button and show Submitting... |
| Dashboard failure | Submit rejects | Show toast and per-listing guidance. Photo or image messages receive a photo-specific hint. |
| Editor failure | Submission rejects after save | Keep the editor open with a retry message. Earlier saves remain. |
| Registration failure | Submission rejects after sync | Retain account and advise submission from My Listings |
| Rejected or suspended | Reason available | Display the reason and the corresponding edit or support action |

Messages can be dismissed. On refresh, returned non-drafts lose their stored warnings. Photo warnings are pruned when the refreshed listing has enough day photos.

## 9. Security, Accessibility & Performance

The dashboard guard controls page access. Server ownership and transition checks decide the action. The stepper exposes an accessible summary and labelled stage icons. The dashboard blocks another click for the tracked row, while the backend handles repeated submissions of already pending or active rows.

## 10. Dependencies

React, router state, session storage, [shared API error mapping](../../frontend/src/lib/apiClient.js), toast context, registration provider and the listing client. The parent dashboard owns inventory refresh.

## 11. Known Limitations, Trade-offs & Technical Debt

Overview maps both REJECTED and SUSPENDED to Unavailable. Use the full card to distinguish them. Edit & Fix opens the editor with listing state and no explicit media step. Timeline copy can imply approval or review without checking the returned status. A fallback cover URL counts as two only in the dashboard helper when the media array is absent.

## 12. Local Testing & Verification

Run from `frontend/`.

```sh
npm test -- src/pages/OwnerRegister/OwnerRegister.test.jsx src/pages/NewBillboardListing/NewBillboardListing.test.jsx src/pages/OwnerDashboard/OwnerDashboard.test.jsx src/pages/OwnerDashboard/ownerDashboardUtils.test.js src/pages/OwnerDashboard/ListingStatusStepper.test.jsx
```

[Registration tests](../../frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx) check the photo threshold. [Wizard tests](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.test.jsx) cover rejected resubmission, draft opt-in, active edits and failed submit after save. [Dashboard tests](../../frontend/src/pages/OwnerDashboard/OwnerDashboard.test.jsx) cover double clicks, alerts and pruning. [Helper](../../frontend/src/pages/OwnerDashboard/ownerDashboardUtils.test.js) and [stepper](../../frontend/src/pages/OwnerDashboard/ListingStatusStepper.test.jsx) tests cover state mapping and accessible rendering. Mocked owner flows do not exercise admin decisions. Full suite execution is pending.
