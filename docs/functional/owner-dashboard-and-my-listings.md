# Functional Document: Owner Dashboard Overview and My Listings

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Owner Dashboard Overview and My Listings |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Frontend Technical Doc | [Owner Dashboard Overview and My Listings](../frontend/owner-dashboard-frontend.md) |
| Linked Backend Technical Doc | [Owner Dashboard Overview and My Listings](../backend/owner-dashboard-backend.md) |
| Related PRs / ADRs | [#68](../prs/PR-68-populate-owner-overview-my-listings.md) · [#127](../prs/PR-127-owner-onboarding-real-state.md) · [#128](../prs/PR-128-listing-status-stepper.md) · [#123](../prs/PR-123-persistent-listing-alerts-and-form-ux-fixes.md) |

## 2. Overview & Business Purpose

An owner with several billboards needs to know which one needs attention. Overview shows account setup and the three newest listings. My Listings shows the whole inventory and the next action for each billboard. A completed setup checklist does not guarantee that a specific listing is ready for review.

## 3. Scope

### In-Scope

Account progress, recent inventory, search, status display, review submission, editing entry points and confirmed deletion.

### Out-of-Scope

The listing editor, upload steps, calendar changes and moderator decisions have separate flows. Quote and revenue samples do not establish commercial activity.

## 4. User Personas & Role Permissions

| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest |
| --- | --- | --- | --- | --- | --- |
| Open the owner dashboard | No | Yes | No | No | No |
| Submit or delete an owned listing | No | Subject to rules below | No | No | No |

These permissions describe owner routes. Administrative review uses separate controls.

## 5. Preconditions & Entry Points

Sign in with the Owner role. Open `/owners/dashboard` for Overview or `/owners/dashboard?tab=listings` for My Listings. Guests return to the owner landing page with a sign-in prompt. A different role goes to its configured dashboard or the home page.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Open Overview"] --> B{"Any listings loaded?"}
    B -->|No inventory| C["Add first listing"]
    B -->|Load failed| D["Retry"]
    D --> A
    B -->|Yes| E["Choose a row or Manage all"]
    E --> F["Search My Listings"]
    F --> G{"Draft ready?"}
    G -->|Needs edits| H["Continue in editor"]
    G -->|Ready| I["Submit for Review"]
    I --> J{"Accepted?"}
    J -->|Yes| K["Reload listing status"]
    J -->|No| L["Read alert and open Edit & Fix"]
```

### 6.2 Step-by-Step Happy Path

1. Check setup progress. An unfinished item can open Profile, the new listing form, My Listings or the availability calendar.
2. Select a recent row or **Manage all**. Both open the full list. Search by name, street, city or billboard type.
3. On a draft, choose **Continue** to edit or **Submit for Review** to send it. A successful submission reloads the list. With moderation enabled the card moves to Pending.
4. Read the stepper on the full card for the exact state. Rejected and suspended listings both appear as **Unavailable** in Overview.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | Each of five checks counts once. A profile, nonblank GST number, any listing, one daylight photo anywhere and one owner-blocked range each earn a step. Holds and confirmed bookings do not count. | Backend |
| BR-02 | The checklist disappears at five steps. Dismiss hides it until Overview mounts again. | Frontend |
| BR-03 | A draft needs two daylight photos on that billboard for submission. One photo can complete the account step while submission still fails. | Backend and UI warning |
| BR-04 | An owner must retain one listing. The total before filtering controls Delete. | Frontend and backend |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Recent inventory | Up to three by creation time, with cover, location, price and badge | Overview | Implemented |
| FN-02 | Find inventory | Text search works locally. Available and Booked can omit relevant rows. | My Listings | Partial |
| FN-03 | Lifecycle | Draft offers Continue and Submit. Pending shows view only. Active offers Edit. Rejected opens Edit & Resubmit. Suspended points to support. | Listing card | Implemented |
| FN-04 | Delete | Separate action across states, subject to confirmation and BR-04 | Listing card | Implemented |
| FN-05 | Commercial figures | Quote requests, views, revenue, rating and Boost feedback use sample or fallback values | Dashboard | Display only |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| Initial load fails | No rows retained | Overview offers Retry. My Listings can look empty after the error toast. | “Unable to load billboard listings right now.” |
| Checklist unavailable | Setup request fails | Inventory remains usable and the checklist stays hidden | No checklist error |
| No search match | Existing inventory filtered out | Clear the search or select All Status | “No listings match your search.” |
| Insufficient photos | Draft has fewer than two daylight photos | Open the alert and return to the editor | “Action required” and “Edit & Fix” |
| Only one listing | Owner tries to delete it | Delete is disabled | “You must have at least one billboard listing” |

**Reading the numbers.** One active billboard and two drafts produce an Active Listings count of three. The “All verified” caption is fixed. An Available badge represents lifecycle status and cannot confirm that a date is free.

## 9. Acceptance Criteria

- **AC-01** With four listings, Overview shows the newest three and Manage all opens all four.
- **AC-02** An incomplete checklist reflects stored progress. A finished checklist disappears.
- **AC-03** Failed submission leaves the draft available to correct. Successful submission refreshes the status.
- **AC-04** Filtering a larger inventory to one result does not trigger the last-listing restriction.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01 | Recent rows | UI | Open four dated listings and select a recent row | Three initially, then four | Pending |
| TC-02 | AC-02, BR-01 | Setup | UI | Complete the last missing step and reopen Overview | Checklist hidden | Pending |
| TC-03 | AC-03, BR-03 | One photo | UI/API | Submit a one-photo draft, add a second and retry | First fails, second reaches Pending with moderation on | Pending |
| TC-04 | AC-04, BR-04 | Count before search | UI | Filter two listings to one, open Delete and cancel | Confirmation available, both listings remain | Pending |

These are manual checks. The technical guides identify the automated tests.

## 11. Dependencies & Assumptions

Listing and checklist requests complete independently. A missing checklist alone cannot prove completion. **Upload GST & PAN** currently checks the GST number only. The [owner profile](owner-profile-and-preferences.md) displays GST as read-only.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| Pending | Submitted for a moderator decision |
| Owner block | A date range the owner marked unavailable |
| Daylight photo | An image stored in the listing's `DAY_PHOTO` category |
