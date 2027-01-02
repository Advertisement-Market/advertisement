# Functional Document: Billboard Listing Creation, Editing and Pricing

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Billboard Listing Creation, Editing and Pricing |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Frontend Technical Doc | [Billboard Listing Creation, Editing and Pricing](../frontend/billboard-listing-frontend.md) |
| Linked Backend Technical Doc | [Billboard Listing Creation, Editing and Pricing](../backend/billboard-listing-backend.md) |
| Related PRs / ADRs | [#32](../prs/PR-32-full-page-owner-billboard-listing-wizard.md) · [#37](../prs/PR-37-unify-billboard-listing-form-and-edit-flow.md) · [#66](../prs/PR-66-billboard-pricing-packages-persistence.md) · [#117](../prs/PR-117-dimension-range-validation-and-owner-dashboard-overview-cleanup.md) |

## 2. Overview & Business Purpose

An owner can save a billboard before its photos are ready. The record holds the physical site, daily asking price, minimum booking period and offers for specific durations. Saving creates inventory. [Submitting it for review](listing-submission-and-moderation.md) controls publication.

## 3. Scope

### In-Scope

Adding another billboard from the dashboard, editing a saved one, setting prices and handing blocked dates and uploads to the next part of the flow.

### Out-of-Scope

Account creation, file processing, booking confirmation, moderation decisions and the standalone calendar. The [upload guide](billboard-media-and-legal-documents.md) explains the third step.

## 4. User Personas & Role Permissions

| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest |
| --- | --- | --- | --- | --- | --- |
| Add a billboard here | No | Yes, below the cap | No | No | No |
| Edit through My Listings | No | Own draft, active or rejected listing | No | No | No |

These permissions describe the owner interface. Pending cards show view-only guidance and suspended cards direct the owner to support.

## 5. Preconditions & Entry Points

Sign in as an owner. Choose Add Listing or use `/owners/listings/new`. For an existing billboard, open My Listings and choose Continue, Edit or Edit & Resubmit. Editing uses `/owners/listings/{id}/edit`.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Open listing wizard"] --> B{"Existing listing?"}
    B -->|Yes| C["Load saved details and offers"]
    B -->|No| D["Enter location and dimensions"]
    C --> E["Check details and pricing"]
    D --> E
    E --> F{"Valid entries?"}
    F -->|No| G["Correct the highlighted value"]
    G --> E
    F -->|Yes| H["Continue to Media Uploads"]
    H --> I["Save details and packages"]
    I --> J{"Review requested?"}
    J -->|Yes| K["Finish uploads and request review"]
    J -->|No| L["Return to My Listings"]
```

### 6.2 Step-by-Step Happy Path

1. Enter the billboard name, street, city, state, PIN, type, dimensions, facing, traffic and audience. Describe any Other selection.
2. Set the daily starting price and minimum booking. Check the base offer, add any promotional rates and mark unavailable dates if needed.
3. Continue to Media Uploads. On a new listing, choose **Save as Draft** to finish later. The normal submit action also saves a draft if fewer than two daylight photos are available.
4. Return to My Listings to confirm the saved details. A draft can be reopened without creating another billboard.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | Creation is blocked when the owner already has 20 listings, including drafts. | Backend |
| BR-02 | The wizard accepts whole feet. Width is 1–200, height 1–100 and optional ground height 0–300. PIN has six digits and cannot start with zero. | Wizard, with separate API checks |
| BR-03 | Enter ₹100 to ₹1,00,00,000 per day with up to two decimal places. Minimum booking is a positive integer up to 1,000 days, weeks or months, or 100 years. | Wizard for daily rate, wizard and service for duration |
| BR-04 | A rate card allows up to ten packages and exactly one base. Duration is compared in days. A week is 7 days, a month 30 and a year 365. | Wizard and backend |
| BR-05 | A blank base rate derives from the daily price and package duration. A promotional offer needs a positive rate. | Mapper and backend |

**Example.** At ₹1,000 per day, a one-month base with a blank rate becomes ₹30,000. A three-month offer of ₹81,000 is the total for 90 days. Adding a second offer for 30 days conflicts with the base. A saved numeric offer remains fixed when only the daily price changes.

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Site details | Enter or revisit specifications | Step 1 | Implemented |
| FN-02 | Pricing | Base and optional promotional packages, discount note | Step 2 | Implemented |
| FN-03 | Availability | Include initial blocks or synchronise changed dates during edit | Step 2 | Implemented |
| FN-04 | Draft | Save now and finish uploads later | Step 3 | Implemented |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| Duplicate duration | One month and 30 days | Correct a package before saving | Duration conflict |
| Missing description | Other selected without text | Stay on details | Prompt for the relevant description |
| Unavailable listing | Invalid edit ID or load fails without fallback | Return to dashboard | No success confirmation |
| Late failure | Details saved, later upload or submission fails | Inspect the saved record before retrying | Stage-specific warning where available |

## 9. Acceptance Criteria

- **AC-01** A new listing saved without photos is available as a draft.
- **AC-02** Reopening preserves configured offers. Equivalent durations cannot coexist.
- **AC-03** Clearing ground height removes the previous value without removing width or height.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01, BR-05 | Default price | UI/API | Set ₹1,000 daily and one month, save a draft, reopen | ₹30,000 base and Draft | Pending |
| TC-02 | AC-02, BR-04 | Duplicate | UI | Add 30 days beside one month | Conflict shown | Pending |
| TC-03 | AC-03 | Clear height | UI/API | Clear ground height and reopen | Ground height absent, dimensions unchanged | Pending |
| TC-04 | BR-01 | Limit | API | Attempt an additional listing at 20 | Creation rejected | Pending |

## 11. Dependencies & Assumptions

The example assumes a blank base rate. The primary site form and registration share pricing utilities. This guide covers the owner dashboard entry point.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| Starting price | Asking price for one day |
| Package rate | Total price for the entire offer duration |
| Minimum booking | Shortest booking period configured on the listing |
