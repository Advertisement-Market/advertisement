# Functional Document: Registration and Onboarding

[Part 1 · Basic registration](#part-1-basic-registration) · [Part 2 · Owner registration and onboarding](#part-2-owner-registration-and-onboarding) · [Part 3 · Advertiser and agency registration](#part-3-advertiser-and-agency-registration)

## 1. Document Metadata & Traceability

| Field | Value |
| :--- | :--- |
| Flow / Module Name | Account registration and marketplace onboarding |
| Document Owner | Unassigned, team to confirm |
| Status | `Draft` |
| Last Verified | 2026-12-24 (static source review) |
| Source revision | `bd351fa` |
| Linked Frontend Tech Doc | [Registration UI and request mapping](../frontend/registration-frontend.md) |
| Linked Backend Tech Doc | [Registration APIs and persistence](../backend/registration-backend.md) |
| Related PRs / ADRs | [#54 · Owner registration](../prs/PR-54-jwt-owner-registration-flow.md), [#127 · Owner onboarding](../prs/PR-127-owner-onboarding-real-state.md), [#130 · Advertiser registration](../prs/PR-130-advertiser-profile-settings-and-registration-hardening.md) |

## 2. Overview & Business Purpose

A visitor can create a basic account to browse, or register directly for a marketplace role. A signed-in member can finish onboarding with the same account. Owners add their first billboard, advertisers describe their business and agencies describe the services they offer.

Useful measures are completion by role, duplicate-email recovery and the share of new owners who submit a first listing. Count listing submission separately from account creation. These are proposed measures, with no reporting assumed.

## 3. Scope

### In-Scope

Account creation, member promotion, first profile, initial owner listing, optional advertiser brief, registration uploads and recovery from incomplete submissions.

### Out-of-Scope

Subsequent profile edits, listing approval decisions, campaign publishing, quotations, bidding and password recovery.

## 4. User Personas & Role Permissions

| Action | Guest | Member | Owner | Advertiser | Agency | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Create a new identity through the sign-up form | Yes | — | — | — | — | — |
| Register directly with a new email | Yes | — | — | — | — | — |
| Complete a marketplace profile on the current account | — | Yes | No | No | No | No |
| Finish the initial billboard after registration | — | — | Own listing | No | No | No |
| Retry advertiser document uploads | — | — | No | Own profile | No | No |

A dash means the action does not apply to that journey. No administrative approval action is available in these forms.

## 5. Preconditions & Entry Points

Open **Create your account** in the authentication dialog or visit `/owners/register`, `/advertisers/register` or `/agencies/register`. The selected role must be enabled. New email accounts also require local registration to be enabled. Existing members should sign in first to retain their account.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Join"] --> B{"Basic?"}
    B -->|Yes| C["Create member"]
    B -->|No| D["Choose role"]
    C -->|Onboard later| D
    D --> E{"Member?"}
    E -->|Yes| F["Use account"]
    E -->|Guest| G["New account"]
    F --> H["Submit form"]
    G --> H
    H --> I{"Accepted?"}
    I -->|No| J["Resolve error"]
    I -->|Yes| K{"Role"}
    K -->|Owner| L["First listing"]
    K -->|Advertiser| M["Profile files"]
    K -->|Agency| N["Agency Hub"]
```

### 6.2 Step-by-Step Happy Path

#### Part 1. Basic registration

1. Enter first and last name, email, country code, phone and password. Accept the terms and select **Create Free Account**.
2. The platform creates a signed-in `MEMBER` by default and shows the success view. No company profile or listing exists yet.
3. When Google sign-up is available, the same dialog offers a separate sign-in flow. A new account created through Google receives the default role. A returning user keeps the existing account.

#### Part 2. Owner registration and onboarding

| Step | Owner action | What happens |
| --- | --- | --- |
| 1. Personal Information | Enter name and mobile. Guests also enter email, complete the mobile check and set a password. | Members reuse the signed-in identity. |
| 2. Business Information | Enter company and office address. Add GSTIN, registration number and business phone if available. | The business address is kept separately from the billboard address. |
| 3. Billboard Details | Enter site name, location, dimensions, type, facing, traffic and audience. | An “Other” choice needs its own description. |
| 4. Pricing & Availability | Set a daily price, minimum duration and unit. Add packages and unavailable dates as needed. | The calendar records dates the owner wants to block. |
| 5. Media Uploads | Choose day, night or surrounding photos and optional video. | Files wait for a listing ID. |
| 6. Legal Data | Supply applicable licence, ownership and approval details and files. | Selected documents join the upload queue. |
| 7. Review & Submit | Review the details, accept terms and submit. | The account, profile and first listing draft are saved together. |

After registration the site uploads the selected files. With two or more day photos and a successful sync, the wizard attempts submission. The usual next state is `PENDING_APPROVAL`. With moderation disabled the listing becomes `ACTIVE`. Fewer than two day photos leave a draft in **My Listings**, even if the account success message mentions review.

#### Part 3. Advertiser and agency registration

| Step | Advertiser | Agency |
| --- | --- | --- |
| 1 | Enter login details and complete the email check as a guest. | Enter login details as a guest. |
| 2 | Provide company, business type and at least one industry. Website and logo are optional. | Provide agency name, type, establishment year and headquarters address. |
| 3 | Enter contact person, designation, email, mobile and office address. A matching verified login email can be reused. | Enter both contact names, designation, business email and mobile. |
| 4 | Add optional GSTIN, PAN and supporting documents. | Select services, industries and experience. Add expertise and portfolio details. |
| 5 | Review, accept terms and submit. | Provide campaigns completed, pricing model and geographic coverage. Add budget, cities and languages as applicable. |
| 6 | — | Add registration number, GSTIN and PAN if available. |
| 7 | — | Review, accept terms and submit. |

**Advertiser outcome.** The five active screens skip project details and budget. The normal result is a company profile with no campaign brief, despite the success text. Selected files upload separately. Use the advertiser dashboard to create a campaign later.

**Agency outcome.** The profile stores capabilities and portfolio text. **Application Sent!** offers a return to the Agency Hub. The screen mentions email and a 48-hour review. Registration alone does not establish delivery, a review deadline or directory publication.

### 6.3 Business Rules

| Rule ID | Description | Enforcement layer |
| --- | --- | --- |
| BR-01 | New local accounts require an unused email. Email matching ignores case. | Backend and database |
| BR-02 | The quick form requires consent in the browser. All three role forms also submit consent for server validation. | UI, plus API for role forms |
| BR-03 | Only a member can upgrade an existing account. The account ID stays the same. | Backend |
| BR-04 | First listing submission requires at least two saved day photos. | UI and backend |
| BR-05 | An advertiser needs a supported business type and 1–20 industries. A supplied GSTIN must be unique among advertisers. | Backend |
| BR-06 | An agency needs at least one service and one industry. | UI and backend |
| BR-07 | A six-digit PIN cannot start with zero. A failed lookup permits manual address entry. | UI and API format checks, UI lookup |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Basic account | Register and start a session | Dialog and API | Implemented |
| FN-02 | Owner onboarding | Create or promote an account and save the first draft | Wizard and API | Implemented |
| FN-03 | File recovery | Retry remaining owner uploads or a failed advertiser file | Web | Implemented |
| FN-04 | Advertiser profile | Save company details. An initial project is optional in the API. | Wizard and API | Project screens disabled |
| FN-05 | Agency profile | Save services, industries, languages and portfolio text | Wizard and API | Partial, see §8 |
| FN-06 | Resume forms | Restore selected owner and advertiser fields in the same tab | Web | 30 minutes since last save, two-hour maximum |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger condition | Expected system behavior | User-facing message or action |
| --- | --- | --- | --- |
| Existing account | Guest owner email already exists | Preserve allowed fields and open sign-in | Sign in and continue. Recheck terms and reselect files if needed. |
| Interrupted owner response | A repeat promotion finds an owner | Clear stale session and prompt for sign-in | “Your owner account is already active. Please sign in again to continue.” |
| Upload interruption | Registration succeeded, file transfer failed | Keep the account and retry remaining files | **Finish Uploading Photos** or retry the advertiser file. Replace an oversized file. |
| Missing consent | Role form submitted without terms | Block submission | “Please accept the Terms of Service to continue.” |
| Agency data gaps | Client names, separate contact email or media entered | Client names can be omitted. The service does not retain a separate business email or upload agency files here. | No field-specific warning identified. |
| Verification | Email or mobile code entered | Current registration code checks are demonstrations in the browser | A checkmark does not establish server verification. |

## 9. Acceptance Criteria

| ID | Rule / Feature | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-01 | BR-01, FN-01 | A guest with an unused email | They complete quick sign-up | A member session starts without a business profile. |
| AC-02 | BR-03, FN-02 | A signed-in member | They submit valid owner details | Their ID remains unchanged and one first draft is created. |
| AC-03 | BR-04, FN-03 | A new owner with one day photo | Upload finishes | The draft remains available without automatic submission. |
| AC-04 | BR-05, FN-04 | A new advertiser | They complete the five active screens | A profile exists with no initial brief. |
| AC-05 | BR-06, FN-05 | An agency with no service selected | They try to leave step 4 | The form asks for at least one service. |
| AC-06 | BR-01, FN-02 | A guest using an existing member email | They submit and sign in from the prompt | The owner form resumes with the saved company details. |

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC | Scenario | Test type | Steps | Expected result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01 | Quick sign-up | Manual | Register a fresh email and reload | Same member, no profile | Pending |
| TC-02 | AC-02 | Promotion | Integration | Compare user ID before and after onboarding | Same ID, owner role, listing ID | Pending |
| TC-03 | AC-03 | Photo threshold | UI | Submit with one day photo, then add a second in My Listings and submit | Draft first, then eligible for review | Pending |
| TC-04 | AC-04 | Profile only | Integration | Submit without a project and inspect briefs | Zero new briefs | Pending |
| TC-05 | AC-05 | Missing service | UI | Remove all services and click Next | Remain on step 4 | Pending |
| TC-06 | AC-06 | Email recovery | UI | Trigger duplicate email and sign in from the owner form | Company retained, no duplicate account | Pending |

Pending means no run was recorded in this review. The linked technical documents identify existing suites.

## 11. Dependencies & Assumptions

Sign-up depends on enabled roles and sign-in providers. PIN lookup assists manual entry. File storage is needed after account creation. Listing moderation and campaign management have separate lifecycles.

## 12. Glossary

| Term | Definition |
| --- | --- |
| Member | A user who has yet to choose a marketplace role. |
| Form draft | Temporary information in the current browser tab, excluding passwords, consent and files. |
| Listing draft | A saved billboard with its own ID that an owner can reopen. |
| Campaign brief | A description of an advertiser’s requirement, budget and intended audience. |
