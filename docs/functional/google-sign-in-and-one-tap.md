# Functional Document: Google Sign-In and One Tap

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Google Sign-In and One Tap |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-01 (static source review) |
| Source revision | `4b7f83a` |
| Linked Backend Tech Doc | [Google account matching and session issuance](../backend/google-sign-in-backend.md) |
| Linked Frontend Tech Doc | [Google button and One Tap](../frontend/google-sign-in-frontend.md) |
| Related PRs / ADRs | [#22 · One Tap and FedCM](../prs/PR-22-google-fedcm-onetap-support.md) · [#26 · Refresh cookie](../prs/PR-26-httponly-cookie-auth.md) |

## 2. Overview & Business Purpose

A returning billboard owner can choose Google and keep the same AdBasket account, role and listings. A first-time visitor can use the same control to join without choosing a local password. Both **Sign In** and **Create Account** lead to the same account lookup. The selected tab only changes the presentation.

A useful measure is the share of Google credentials submitted that result in an AdBasket session, split by entry point if tracked. A prompt that never appeared is not a failed submission. No reporting or target is assumed.

## 3. Scope

### In-Scope

Google buttons, the optional One Tap prompt, account matching, initial sign-in feedback and session creation.

### Out-of-Scope

[Local login](email-password-login.md), [role registration and onboarding](registration-and-onboarding.md), [password recovery](forgot-password-and-reset.md), later session renewal and account unlinking.

## 4. User Personas & Role Permissions

| Person | What happens after successful Google sign-in |
| --- | --- |
| Visitor with no matching account | Receives the configured default role, normally `MEMBER`. No business profile or listing is created. |
| Returning member | Keeps the same identity. The member can complete role onboarding separately. |
| Existing owner, advertiser, agency user or admin | Keeps the stored role. Google sign-in offers no role selection or promotion. |
| Already signed-in visitor | The application skips the automatic One Tap prompt. |

## 5. Preconditions & Entry Points

The website needs a Google client ID to display Google controls. The server must also allow Google sign-in and recognize the credential's client ID. New accounts require an enabled default role.

- **Manual** — open the authentication dialog and choose Google on either tab.
- **One Tap** — the application requests a prompt for a signed-out visitor. Browser settings, the Google session and previous dismissals can affect visibility. The dialog remains available.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Choose Google in the dialog"] --> C["Send Google credential"]
    B["Accept One Tap"] --> C
    C --> D{"Server accepts credential?"}
    D -->|No| E["Sign-in stops"]
    D -->|Yes| F{"Account match?"}
    F -->|Google ID| G["Reuse account"]
    F -->|Unlinked email| H["Link existing account"]
    F -->|None| I{"Default role enabled?"}
    I -->|No| E
    I -->|Yes| J["Create basic account"]
    G --> K["Start AdBasket session"]
    H --> K
    J --> K
```

### 6.2 Step-by-Step Happy Path

1. The visitor selects a Google account. Only the Google credential is submitted, even from the Create Account tab.
2. AdBasket checks the credential and searches for the stored Google account ID. If it finds no match, it checks the email address.
3. For a matching local account with no Google link, AdBasket adds the link and keeps the existing password and role. With no matching account it creates a basic identity.
4. The site updates the signed-in user, shows **You're signed in with Google.** and closes any open authentication dialog. Neither success handler forces dashboard navigation.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | Request One Tap only when Google is configured and the visitor is signed out. | Frontend |
| BR-02 | Require an enabled provider and a credential accepted for this AdBasket client. | Backend |
| BR-03 | Look up the Google ID before email. Linking an unlinked account preserves its role and local credentials. | Backend |
| BR-04 | Create an account only after both lookups miss and the default role is enabled. | Backend |
| BR-05 | Apply the returned AdBasket session before confirming success. | Frontend |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Google buttons | Both dialog tabs use the same sign-in operation. | Web | Implemented |
| FN-02 | One Tap | An eligible visitor may see a Google prompt. | Web | Conditional |
| FN-03 | Account matching | Reuse, link or create an account. | API | Implemented |
| FN-04 | Session | Update the current user and close the dialog. | Web and API | Implemented |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| No Google option | Client ID absent | Hide the button and skip One Tap. | None |
| Button unavailable | Google script fails to load | Show fallback text in the button area. | Google sign-in is unavailable right now. |
| Manual sign-in rejected | Server rejects the credential | Keep the dialog open. Show an alert and toast. | For an audience mismatch, “This Google sign-in was not issued for The AdBasket.” |
| One Tap sign-in rejected | The One Tap callback receives a failed sign-in result | Leave the visitor on the page. The dialog is still available. | No error toast from this callback |
| New account blocked | Default role unavailable | Do not create the account. | The manual flow displays the registration error. |

**Review boundary.** A matching email that already carries a different Google ID is outside the usual linking path. The implementation does not present an account-conflict screen. See [backend limitations](../backend/google-sign-in-backend.md#12-known-limitations-trade-offs--technical-debt).

## 9. Acceptance Criteria

- **AC-01 (BR-01, FN-02)** — Given a signed-in visitor, when the app mounts, then One Tap does not request a prompt.
- **AC-02 (BR-02, FN-01)** — Given a disabled Google provider, when the visitor submits a credential, then the server stops before Google verification.
- **AC-03 (BR-03, FN-03)** — Given an unlinked local account with a matching email, when Google sign-in succeeds, then the same account gains the Google link and retains its role.
- **AC-04 (BR-04, FN-03)** — Given no matching account, when the default role is disabled, then registration stops without saving a user.
- **AC-05 (BR-04, BR-05, FN-04)** — Given a new identity and the default configuration, when sign-in succeeds, then the site shows a signed-in member without starting a role wizard.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01 | Active session | UI | Load with a signed-in user and check the prompt call. | No prompt request | Pending |
| TC-02 | AC-02 | Provider policy | Unit | Run the disabled-provider case. | Verification skipped | Pending |
| TC-03 | AC-03 | Local account | Unit and UI | Use an unlinked fixture and compare identity and role before and after linking. | Same ID and role, Google link saved | Pending |
| TC-04 | AC-04 | Disabled role | Unit | Run the new-user case with the default role disabled. | No account saved | Pending |
| TC-05 | AC-05 | First visit | UI and API | Complete sign-in with a fresh test identity. | Member session, no listing | Pending |

These are verification targets. The [backend test inventory](../backend/google-sign-in-backend.md#13-local-testing--verification) identifies the assertions that already exist. UI checks remain pending in the application.

## 11. Dependencies & Assumptions

Google Identity Services supplies the credential. AdBasket relies on Google's verification response, the configured client, the account store and the shared session mechanism. A successful Google choice alone does not confirm an AdBasket session.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| One Tap | The optional Google account prompt shown outside the dialog. |
| Google subject | The Google account identifier used for the first lookup. |
| Account linking | Saving that identifier on an existing AdBasket account. |
