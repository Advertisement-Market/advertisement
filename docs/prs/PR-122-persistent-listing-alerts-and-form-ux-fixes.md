# Frontend Technical Document: Persistent Listing Review Alerts, Day Photo Badge, and Wizard Sidebar Fix

- **PR Link / Ticket:** Advertisement-Market/advertisement#122
- **Branch:** `fix/persistent-listing-alerts`
- **Author:** @vedant
- **Date:** 2026-12-11
- **Module / Package:**
  - `frontend/src/pages/OwnerDashboard`
  - `frontend/src/pages/OwnerRegister`
  - `frontend/src/pages/NewBillboardListing`
  - `frontend/src/features/register`
  - `frontend/templates`

---

## 1. Overview & Business Requirements

- **Goal:** Prevent owners from missing why a draft billboard listing cannot be submitted for review, clarify the Day Photos requirement badge so it reflects draft saving vs. verification, and remove the misleading `"Sign in to your account"` link from the Add/Edit Billboard Listing wizard sidebar.
- **User Impact:**
  - **Persistent Action-Required Indicator & Warning Box:** Any `DRAFT` listing missing the required 2 daylight photos (`DAY_PHOTO`) persistently displays a red **Action required** caution badge. Clicking **Action required** or clicking **Submit for Review** (when submission fails) opens a persistent, dismissible red alert banner explaining the reason and action needed (with **Edit & Fix** and **Dismiss** controls) and persists across page refreshes via `sessionStorage`. Failed **Submit for Review** also triggers an immediate error toast. Routine confirmations (such as `"Billboard listing deleted successfully."`) remain transient toasts.
  - **Accurate Day Photos Badge:** Updated the Day Photos badge from `Mandatory · Min 2` to `Min 2 for Verification` across Owner Registration, Add Listing, and Edit Listing so owners understand that listings can still be saved as drafts without 2 photos.
  - **Clean Add/Edit Listing Sidebar:** Removed the `"Already registered? Sign in to your account"` link from the Add New Billboard Listing and Edit Billboard Listing wizard sidebar while preserving it on registration flows.

---

## 2. Alert & Submission Flow (Mermaid)

```mermaid
flowchart TD
    A["DRAFT Listing in My Listings"] --> B{"< 2 DAY_PHOTO entries?"}
    B -- "Yes" --> C["Show persistent red 'Action required' badge"]
    B -- "No" --> D["No photo-requirement badge"]
    C -- "Click 'Action required'" --> E["Toggle persistent red warning box (.lcf-review-alert)"]
    A -- "Click 'Submit for Review'" --> F["ownerListingApi.submitListing(id)"]
    F -- "Error (e.g. missing photos)" --> G["Show immediate error toast + open warning box (persisted in sessionStorage)"]
    F -- "Success" --> H["Show transient success toast + refresh listings"]
    E -- "Click 'Edit & Fix'" --> I["Navigate to Edit Billboard Listing"]
    E -- "Click 'Dismiss (×)'" --> J["Close warning box (Action required badge remains until >= 2 day photos)"]
```

---

## 3. Detailed Changes by Commit

### 3.1 Persistent Review Alerts & Action-Required Badge (`84863fb`)

- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`:**
  - Added `reviewErrors` state backed by `sessionStorage` (`ad_basket_review_errors_<userId>`) with `openReviewAlert` and `dismissReviewError` helpers.
  - Updated `handleSubmitForReview` to store a reason + action message in `reviewErrors[listing.id]` and trigger an immediate `showToast(..., 'error')` on failure; clears stored errors on successful submit or listing deletion.
  - Computed `missingRequiredPhotos` from `l.media` (`DAY_PHOTO` count `< 2`, or `!l.coverPhotoUrl` when `media` is omitted) on `DRAFT` listings and rendered a persistent red `.lcf-caution-badge` (**Action required**) button in the card header.
  - Rendered `.lcf-review-alert` (`role="alert"`) with a caution triangle SVG, reason + action text, **Edit & Fix** button, and **Dismiss** (`×`) button.
- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.css`:**
  - Added `.lcf-caution-badge`, `.lcf-review-alert`, `.lcf-review-alert-body`, `.lcf-review-alert-icon`, `.lcf-review-alert-actions`, and `.lcf-review-alert-dismiss` red warning styles.
- **`frontend/src/pages/OwnerDashboard/OwnerDashboard.test.jsx`:**
  - Updated the failed-submit test to verify persistent **Action required** visibility before clicking **Submit for Review**, toggling/dismissing the warning box, persistence across remount via `sessionStorage`, and clearing on dismiss.

---

### 3.2 Day Photos Badge Wording (`a61f1cb`)

- **`frontend/src/pages/OwnerRegister/steps.jsx`**, **`frontend/src/pages/NewBillboardListing/steps.jsx`**, and **`frontend/templates/owner-register.html`:**
  - Replaced `Mandatory · Min 2` with `Min 2 for Verification` on the Day Photos upload section badge.

---

### 3.3 Hide Sidebar Sign-In Link in Add/Edit Listing (`36b75c9`)

- **`frontend/src/features/register/RegisterShell.jsx`:**
  - Conditionally rendered `.sidebar-bottom` (`Already registered? Sign in to your account`) only when `signInTo` is provided.
- **`frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx`:**
  - Removed `signInTo={ROUTES.ownerListingsTab}` from `<RegisterShell>` (used by both Add New Billboard Listing and Edit Billboard Listing).

---

## 4. Verification

| Suite | Command | Result |
| :--- | :--- | :--- |
| Frontend Dashboard & Calendar | `npm test -- --run src/pages/OwnerDashboard/OwnerDashboard.test.jsx src/pages/OwnerDashboard/CalendarPage.test.jsx src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx` | **3 files, 54 passed** |
| Frontend Registration & Listing | `npm test -- --run src/pages/NewBillboardListing/NewBillboardListing.test.jsx src/pages/OwnerRegister/OwnerRegister.test.jsx` | **2 files, 96 passed** |
