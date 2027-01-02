# Functional Document: Listing Submission, Verification and Moderation

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Listing Submission, Verification and Moderation |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Frontend Technical Doc | [Listing Submission, Verification and Moderation](../frontend/listing-moderation-frontend.md) |
| Linked Backend Technical Doc | [Listing Submission, Verification and Moderation](../backend/listing-moderation-backend.md) |
| Related PRs / ADRs | [#39](../prs/PR-39-owner-billboard-media-pipeline.md) · [#56](../prs/PR-56-listing-submit-auth-error-propagation.md) · [#123](../prs/PR-123-persistent-listing-alerts-and-form-ux-fixes.md) · [#128](../prs/PR-128-listing-status-stepper.md) |

## 2. Overview & Business Purpose

A billboard saved by an owner may still need a moderator's decision. My Listings shows the stored status and any reason the owner needs to act on. The key question after a save is whether the listing is still a draft, awaiting a decision or active.

## 3. Scope

### In-Scope

Owner submission, review readiness, approval, rejection, correction, suspension, restoration and the changes that trigger another review.

### Out-of-Scope

Account identity verification, legal adjudication, guaranteed turnaround times, bookings and the design of a production admin portal. The reviewed admin actions are API operations.

## 4. User Personas & Role Permissions

| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest |
| --- | --- | --- | --- | --- | --- |
| Submit own eligible billboard | No | Yes | No | No | No |
| See private review reasons in My Listings | No | Own inventory | No | No | No |
| Approve, reject, suspend or restore through admin API | No | No | No | Yes | No |
| Mark an active listing as featured | No | No | No | Yes | No |

Moderator permissions above refer to the admin endpoints. The development console has a separate implementation.

## 5. Preconditions & Entry Points

An owner needs a saved listing and at least two stored daylight photos for submission. Start from registration, the final step of the [listing wizard](billboard-listing-and-pricing.md) or My Listings. A moderator needs a listing in a state eligible for the requested decision.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

Default moderation flow for a listing that meets the photo requirement.

```mermaid
flowchart TD
    D["Draft"] -->|Submit| P["Pending approval"]
    P -->|Approve| A["Active"]
    P -->|Reject with reason| R["Rejected"]
    R -->|Save corrections| D
    A -->|Add or remove files| P
    P -->|Suspend| S["Suspended"]
    A -->|Suspend| S
    S -->|Admin restores| D
```

### 6.2 Step-by-Step Happy Path

1. Save the billboard and its [daylight photos](billboard-media-and-legal-documents.md). From a draft card choose **Submit for Review**, or check **Submit for Review once saved** while editing it.
2. The service checks ownership, status and recorded daylight photos. Under the default setting the status becomes Pending Approval. The owner sees **In review — view only**.
3. Approval checks the photos again and makes the record Active. For rejection, the owner sees a note explaining the required correction.
4. Choose **Edit & Resubmit** on a rejected card. Saving the edit returns it to Draft and clears the rejection reason. The wizard then attempts submission again. Reopen My Listings to confirm the outcome.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | A new listing with fewer than two daylight photos stays a draft. Night photos and documents cannot replace daylight photos. | UI and backend |
| BR-02 | The owner API accepts draft or rejected records. Submitting an already pending or active record returns the same state. | Backend |
| BR-03 | Only a pending listing may be approved or rejected. Reject and suspend require a nonblank reason up to 500 characters. | Admin API |
| BR-04 | Pending or active listings may be suspended. Restoring a suspension clears the reason and produces a draft. | Admin API |
| BR-05 | An actual file addition or removal on an active listing triggers review. Price, display order or cover alone keep it active. Leaving Active clears featured placement. | Backend |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | First submission | Registration can automatically request review after successful upload | Registration | Implemented |
| FN-02 | Draft management | Save for later or explicitly submit | Editor and My Listings | Implemented |
| FN-03 | Decision | Approve or return with a reason | Admin API | Implemented |
| FN-04 | Correction | View rejection note, edit and resubmit | My Listings and editor | Implemented |
| FN-05 | Suspension | Show reason and support guidance, restore through admin API | Dashboard and API | Implemented |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| Missing photos | Owner submits an incomplete draft | Keep draft, offer editor | “Action required” and “Edit & Fix” |
| Partial save | Draft or rejected edit succeeds but submission fails | Check saved state before retrying | “Changes saved, but submitting for review failed” |
| Rejected | Admin requests changes | Show reason on the full card | “Rejection note” |
| Suspended | Admin suspends listing | Block editor updates and submission | “Contact support to restore” |
| Review disabled | Valid submission with moderation turned off | Listing becomes Active immediately | Confirmation may still refer to review |

## 9. Acceptance Criteria

- **AC-01** A draft with two stored daylight photos can reach Pending Approval under default settings.
- **AC-02** An owner can see the rejection reason, correct the record and request another review.
- **AC-03** Restoration requires a new submission before publication.
- **AC-04** A gallery change triggers review while a price-only change preserves Active.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01, BR-01 | Photo threshold | API | Submit with one day photo, then two | First rejected, second pending | Pending |
| TC-02 | AC-02 | Corrections | UI/API | Reject, save edit, resubmit | Rejected, Draft, then Pending | Pending |
| TC-03 | AC-03 | Restore | API | Suspend an active fixture and restore | Draft, suspension reason cleared | Pending |
| TC-04 | AC-04 | Active changes | API | Edit price, then add a night photo | Active, then Pending | Pending |
| TC-05 | BR-02 | Duplicate submit | API | Submit a pending listing again | Same state | Pending |

## 11. Dependencies & Assumptions

The diagram assumes moderation is enabled. A success message alone cannot establish approval. The stored status determines the next action. “24–48 hours” appears in the timeline as guidance. The reviewed service does not schedule automatic approval.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| Active | Approved or activated inventory, independent of date availability |
| Featured | Separate flag for showcase placement |
| Restored | Suspension lifted and listing returned to Draft |
