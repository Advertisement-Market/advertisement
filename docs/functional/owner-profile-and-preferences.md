# Functional Document: Owner Profile and Notification Preferences

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Owner Profile and Notification Preferences |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Frontend Technical Doc | [Owner Profile and Notification Preferences](../frontend/owner-profile-frontend.md) |
| Linked Backend Technical Doc | [Owner Profile and Notification Preferences](../backend/owner-profile-backend.md) |
| Related PRs / ADRs | [#72](../prs/PR-72-owner-profile-persistence.md) · [#74](../prs/PR-74-owner-profile-settings-frontend.md) · [#125](../prs/PR-125-flaky-notification-toggle-test.md) |

## 2. Overview & Business Purpose

An owner can change the city shown on their business profile and turn on Weekly digest during the same visit. Each change has its own save action. The city stays in the form until **Save Changes** succeeds. The digest checkbox sends its update immediately.

## 3. Scope

### In-Scope

Opening Profile, reading saved account details, editing the five visible fields, refreshing the displayed name and saving four notification choices.

### Out-of-Scope

Account registration, changing email or GST, uploading identity documents, reading inbox items and delivering messages. The Current Plan panel shows fixed content. Upgrade and Manage Billing display messages only.

## 4. User Personas & Role Permissions

| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest |
| --- | --- | --- | --- | --- | --- |
| Read or update own owner profile | No | Yes | No | No | No |
| Save owner notification choices | No | Yes | No | No | No |
| Change email or GST through Profile | No | No | No | No | No |

Access is specific to this owner page and its APIs.

## 5. Preconditions & Entry Points

Sign in as an owner with an existing owner profile. Choose **Profile** in the sidebar or account menu, or open `/owners/dashboard?tab=settings`. The incomplete **Upload GST & PAN** step in [Overview](owner-dashboard-and-my-listings.md) points here too. The page displays the GST number but has no upload action.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Open Profile"] --> B["Load details and preferences independently"]
    B --> C{"What changed?"}
    C -->|Profile field| D["Select Save Changes"]
    D --> E{"Profile saved?"}
    E -->|Yes| F["Refresh form and account name"]
    E -->|No| G["Keep edits and show error"]
    C -->|Checkbox| H["Show choice and save all four"]
    H --> I{"Preferences saved?"}
    I -->|Yes| J["Keep saved choices"]
    I -->|No| K["Revert changed choice and show error"]
```

### 6.2 Step-by-Step Happy Path

1. Open Profile and wait for saved details and checkboxes to load. The page can briefly show cached identity and default choices.
2. Change First Name, Last Name, Phone, Business Name or City. Email and GST Number remain read-only.
3. Choose **Save Changes**. The button reads **Saving...** while the request is in progress. A successful save updates the form and the displayed name.
4. Change one checkbox under Notifications. It saves independently. Reopen Profile to confirm the choice persisted.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | First Name, Business Name and City cannot be cleared. Last Name and Phone may be cleared. | Backend |
| BR-02 | Email and GST Number cannot be changed here, including through the profile update API. | Frontend and backend |
| BR-03 | Without stored preferences, New quote requests, Tender board matches and Payment confirmations are on. Weekly digest is off. | Frontend initial state and backend defaults |
| BR-04 | Changing one checkbox submits all four choices. Profile edits do not travel with them. | Frontend and backend |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Account details | Display saved identity and business information | Owner Profile | Implemented |
| FN-02 | Edit profile | Explicit save, confirmation and updated account name | Save Changes | Implemented |
| FN-03 | Preferences | Immediate save with reversal on failure | Notifications | Implemented |
| FN-04 | Plan controls | Fixed plan text and click feedback | Current Plan | Display only |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| Profile unavailable | Details fail to load | Previously shown values can remain while choices load separately | Server error or “Failed to load your profile.” |
| Invalid edit | Required value blank or phone invalid | Save fails. Correct the field and retry. | First returned field error when available |
| Profile saved | Server accepts changes | Saved values replace form entries | “Profile saved successfully!” |
| Choices unavailable | Preferences fail to load | Current checkboxes may still show defaults. Reopen before editing. | Server error or “Failed to load notification preferences.” |
| Toggle fails | Update rejected | Changed checkbox rolls back | Server error or “Failed to save notification preference.” |

Leaving the tab discards unsaved form edits. A successful preference change does not save the rest of the form.

## 9. Acceptance Criteria

- **AC-01** Both Profile links show the owner's persisted values with email and GST locked.
- **AC-02** A saved name appears in the dashboard. An invalid edit leaves the form available for correction.
- **AC-03** A checkbox change persists after reopening without pressing Save Changes. An unsaved city edit does not.
- **AC-04** After a failed single toggle the previous choice returns and an error appears.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01, BR-02 | Navigation | UI | Open Profile from each menu | Same values and two read-only fields | Pending |
| TC-02 | AC-02, BR-01 | Correct a name | UI | Clear first name, save, then enter a valid name and save | Error first, then refreshed name | Pending |
| TC-03 | AC-03, BR-04 | Independent saves | UI | Edit city, toggle digest, wait for success and reopen | Original city and updated digest | Pending |
| TC-04 | AC-04 | Failed write | UI with mocked failure | Reject one checkbox update | That choice reverts and an error appears | Pending |
| TC-05 | BR-03 | First visit | API | Read preferences before any update | First three on, digest off | Pending |

These are proposed verification steps. The technical guides list existing automated coverage.

## 11. Dependencies & Assumptions

The page relies on the authenticated account and saved owner record. Preference storage records the owner's choices. The reviewed flow does not establish which messages a delivery service will send.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| Business Name | Company name on the owner profile |
| Weekly digest | The fourth saved preference, initially off |
| Read-only | A displayed field that cannot be edited through this page |
