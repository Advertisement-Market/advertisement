# Functional Document: Session Management, Page Access and Logout

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Session Management, Page Access and Logout |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-01 (static source review) |
| Source revision | `4b7f83a` |
| Linked Backend Tech Doc | [Session APIs and token rotation](../backend/session-management-backend.md) |
| Linked Frontend Tech Doc | [Page guards, retries and logout](../frontend/session-management-frontend.md) |
| Related PRs / ADRs | [#26 · Refresh cookie](../prs/PR-26-httponly-cookie-auth.md) · [#55 · Route guards](../prs/PR-55-owner-route-protected-guards.md) |

## 2. Overview & Business Purpose

An owner returns to the dashboard after a break. The site still shows their name, but the next request for billboard listings needs fresh credentials. If AdBasket can renew the session, it repeats the request once without interrupting the owner. If renewal is refused, the site clears the local session and asks the owner to sign in again.

## 3. Scope

### In-Scope

Returning to the site, opening restricted pages, renewing a session, responding to expiry and signing out from the current session.

### Out-of-Scope

Account creation, Google account matching, password recovery and changes to saved listings or campaigns. This flow has no “sign out everywhere” control.

## 4. User Personas & Role Permissions

| Visitor | Owner dashboard and listing editors | Advertiser dashboard and campaign editors |
| --- | --- | --- |
| Signed out | Redirect to `/owners` with a sign-in prompt in a toast | Redirect to `/advertisers` with the same toast |
| Owner | Allowed | Return to owner dashboard |
| Advertiser | Return to advertiser dashboard | Allowed |
| Agency | Return to agency dashboard | Return to agency dashboard |
| Member or another unmapped role | Return to `/` | Return to `/` |

The agency dashboard itself has no equivalent page guard in the current route table. The API enforces role permissions independently.

## 5. Preconditions & Entry Points

A session starts after [email login](email-password-login.md), [Google Sign-In](google-sign-in-and-one-tap.md) or a successful [registration or onboarding](registration-and-onboarding.md) response. A direct link can open a guarded page before any API request. The account menu provides **Logout**. Signing out of AdBasket leaves the Google account separate. An eligible visitor may see One Tap again.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Open a restricted page"] --> B{"Saved user?"}
    B -->|No| C["Show sign-in toast and return to role landing page"]
    B -->|Yes| D{"Required role?"}
    D -->|No| E["Go to own dashboard or home"]
    D -->|Yes| F["Request page data"]
    F -->|Success| G["Display data"]
    F -->|Renewable 401| H{"Session renewed?"}
    H -->|Yes| I["Retry the request once"]
    I -->|Success| G
    I -->|Failure| J["Return error to page"]
    H -->|Network or server failure| J
    H -->|Rejected| K["Clear local session and request sign-in"]
    F -->|Invalid session| K
    F -->|Other failure| J
```

### 6.2 Step-by-Step Happy Path

1. An owner reloads the dashboard. The site restores the saved user and checks the owner role.
2. The listings request returns an authentication error because the access token expired.
3. The browser sends the refresh cookie. AdBasket replaces the credentials and returns the current user.
4. The site repeats the listings request with the new access token. The owner sees the result without re-entering a password.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | Signed-out visitors and signed-in users with a different role have different destinations. | Router |
| BR-02 | Renew on an eligible failed request. Retry that request at most once. | Web client |
| BR-03 | A temporary renewal failure preserves the session and registration drafts. A definitive rejection clears them in the affected tab. | Web client |
| BR-04 | A successful renewal replaces the refresh token. The old one cannot renew the session again after rotation. | API |
| BR-05 | Logout clears local state immediately. The server revokes the presented refresh token when it receives the request. | Web client and API |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Page access | Check cached user and role before displaying a guarded page. | Web | Implemented |
| FN-02 | Session renewal | Recover eligible requests and update the signed-in user. | Web and API | Implemented |
| FN-03 | Expiry | Clear local state and request sign-in after a definitive rejection. | Web | Implemented |
| FN-04 | Logout | End local access and request server-side revocation. | Account menu | Implemented |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| Guest follows a private link | No saved user | Return to the corresponding public page. | “Please sign in to access that page.” |
| Refresh refused | Expired, invalid or revoked refresh token | Clear local credentials and owner and advertiser registration drafts in this tab. Request the login view. | “Your session has expired. Please sign in to continue.” |
| Account disabled | Renewal rejects a disabled account | Clear the same local data. Request the login view. | “This account has been disabled. Please contact support.” |
| Connection interrupted | Renewal times out or returns a server error | Return the error to the page and keep local state. | Depends on the page |
| Unsaved advertiser profile | Advertiser selects Logout with unsaved settings | Cancelling keeps the user on the dashboard and stops logout. | “You have unsaved profile changes. Leave without saving?” |
| Logout request fails | Browser cannot reach the server | Clear local state and return home. Server revocation remains unconfirmed. | “You have been signed out.” |

A redirect toast can replace the expiry message. The login dialog appears only on pages that mount it. The owner landing page disables that dialog.

## 9. Acceptance Criteria

- **AC-01 (BR-01, FN-01)** — Given an advertiser, when they open an owner listing editor, then the site redirects to the advertiser dashboard without asking them to sign in again.
- **AC-02 (BR-02, BR-04, FN-02)** — Given an expired access token and a valid refresh cookie, when listings load, then the client retries once with new credentials.
- **AC-03 (BR-03, FN-03)** — Given a failed renewal, when the cause is a server outage, then drafts remain. When renewal is refused for invalid credentials, the affected tab clears both registration draft types.
- **AC-04 (BR-05, FN-04)** — Given unsaved advertiser settings, when the advertiser cancels the logout prompt, then the session stays active.
- **AC-05 (BR-05, FN-04)** — Given a valid session, when logout succeeds, then the user returns home and the previous refresh token is revoked.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01 | Wrong role | UI | Open an owner editor as an advertiser. | Advertiser dashboard | Pending |
| TC-02 | AC-02 | Session renewal | UI and API | Load listings after access expiry with a valid cookie. | One refresh and one replay | Pending |
| TC-03 | AC-03 | Temporary failure | Client | Simulate a 503 during renewal with saved drafts. | User and drafts retained | Pending |
| TC-04 | AC-03 | Expired session | Client | Simulate rejected renewal with drafts for both roles. | Session and drafts cleared in this tab | Pending |
| TC-05 | AC-04 | Cancel logout | UI | Change advertiser settings, select Logout and cancel. | No logout request | Pending |
| TC-06 | AC-05 | Confirm logout | UI and API | Sign out and check the home page and token record. | Signed-out view and revoked token | Pending |

The matrix describes application checks. The technical guides list existing automated coverage separately.

## 11. Dependencies & Assumptions

The browser must retain the saved user for immediate page restoration and allow the refresh cookie for normal renewal. Other open tabs can pick up a changed user. Each tab keeps its own registration drafts.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| Access token | Short-lived credential sent with API requests. |
| Refresh token | Credential used to obtain a replacement session. |
| Replay | The client repeats the failed request with updated credentials. |
