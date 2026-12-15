# Functional Document: Email and Password Login

> **Scope:** Cross-stack living specification for signing in with an existing email/password account.

## 1. Document Metadata & Traceability
| Field | Value |
| :--- | :--- |
| Flow / Module Name | Email and Password Login |
| Document Owner | Unassigned; team to confirm |
| Status | `Draft` |
| Last Verified | 2026-12-14 (static source review) |
| Linked Backend Tech Doc | [Login — Backend Technical Documentation](../backend/auth-login.md) |
| Linked Frontend Tech Doc | [Login — Frontend Technical Documentation](../frontend/auth-login.md) |
| Related PRs / ADRs | [#12](../prs/PR-12-config-driven-hotreload.md), [#15](../prs/PR-15-centralize-error-messages.md), [#26](../prs/PR-26-httponly-cookie-auth.md); documentation standard [#81](../prs/PR-81-living-doc-templates.md). No flow-specific ADR identified. |

## 2. Overview & Business Purpose
- **Problem Statement:** Returning users need to establish their identity before accessing account-specific marketplace functionality.
- **Business Goals & KPIs:** Successful sign-in rate (successful submissions / total submissions), median sign-in duration and failed sign-in rate are proposed measures. Targets and instrumentation have not been established in the reviewed implementation.
- **Summary:** A shared sign-in modal accepts credentials for existing accounts. Successful authentication establishes a session using the existing account role, displays confirmation and closes the modal without forcing a dashboard redirect.

## 3. Scope
### In-Scope
- Opening the shared modal, entering credentials, password visibility, validation, submission, authentication feedback and initial session establishment.
### Out-of-Scope
- Google sign-in, account creation, role onboarding, password recovery, subsequent token renewal/logout and role-specific dashboard functionality.

## 4. User Personas & Role Permissions
| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest (Unauthenticated) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Initiate local sign-in with an existing eligible account | Yes | Yes | Yes | Yes | Yes |
| Obtain session for account's existing role after valid credentials | Yes | Yes | Yes | Yes | Yes, if account exists |
| Change role through login | No | No | No | No | No |

Columns describe account roles, not existing session requirements. The `MEMBER` role is also supported; sign-in does not complete marketplace onboarding. A guest without an account cannot authenticate.

## 5. Preconditions & Entry Points
- **Authentication / Account State:** No prior session required; account must be enabled and have usable local credentials. Email verification is not an explicit gate in the reviewed login service.
- **Required Data / Setup:** Local sign-in enabled by feature policy; email and password; reachable backend and database.
- **UI Entry Points:** Sign-in actions in homepage/shared navigation and browse flows; Owner registration and session expiry bridge also invoke the shared modal.
- **System / Event Triggers:** User submits Sign In; expiry handling may prompt sign-in again.

## 6. Functional Flows & Business Rules
### 6.1 End-to-End Flow Diagram
```mermaid
flowchart TD
    A[Open Sign In modal] --> B[Enter email and password]
    B --> C{Browser validation passes?}
    C -- No --> B
    C -- Yes --> D[Submit credentials]
    D --> E{Backend accepts credentials?}
    E -- No --> F[Show error and allow retry]
    F --> B
    E -- Yes --> G[Establish session]
    G --> H[Show confirmation and close modal]
```

### 6.2 Step-by-Step Happy Path
1. User opens Sign In from a page supporting the shared modal.
2. User enters email and password; password can be revealed using the visibility control.
3. Valid form submission disables the submit button and displays “Signing in…”.
4. Backend verifies the account and credentials, issues tokens and returns account information.
5. Browser receives refresh cookie; frontend persists access token and user details, updates shared auth state, shows “You're signed in.” and closes the modal. The current page is retained by the shared handler.

### 6.3 Business Rules
| Rule ID | Description | Enforcement Layer |
| :--- | :--- | :--- |
| `BR-01` | Email and password required; email must be valid. | Frontend + Backend |
| `BR-02` | Local provider must be enabled. | Backend |
| `BR-03` | Credentials must match an enabled account; rejection must not distinguish unknown email from wrong password. | Backend + Frontend |
| `BR-04` | Submit button disabled while request is in progress; restored after completion. | Frontend |
| `BR-05` | Successful login retains account role and establishes session without creating a listing or changing role. | Backend + Frontend |
| `BR-06` | Failed authentication must show feedback and permit retry while modal remains open. | Frontend |

## 7. Functionalities Built & Feature Matrix
| Feature ID | Functionality | Description | UI / Channel | Status |
| :--- | :--- | :--- | :--- | :--- |
| `FN-01` | Shared sign-in | Reusable modal with local credentials | Web UI + API | Implemented in source |
| `FN-02` | Password visibility | Toggle masked/plain input | Web UI | Implemented in source |
| `FN-03` | Submission feedback | Loading text, inline errors and toasts | Web UI | Implemented in source |
| `FN-04` | Session establishment | Tokens and account state; cached user survives reload | Web UI + API | Implemented in source |
| `FN-05` | Remember me | Checkbox displayed but does not affect persistence | Web UI | UI only |

Deployment/live status not verified.

## 8. Edge Cases, Validations & Error Handling
| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| :--- | :--- | :--- | :--- |
| Missing/malformed input | Empty fields or invalid email | Browser blocks submission; direct API returns 400 | Native browser validation or backend field message |
| Invalid credentials | Unknown account, wrong password or disabled account | 401; modal remains open for retry | “Incorrect email or password. Please double-check your credentials and try again.” |
| Local sign-in unavailable | Provider excluded by policy | 400; no new session | Backend error message displayed |
| Network/server failure | Request fails | Inline error and toast; submit re-enabled | Resolved API error or connectivity/fallback message |
| Repeated click | Request in progress | Submit button disabled | “Signing in…” |
| Remember me selected | Checkbox toggled | Same persistence behavior as unchecked | No separate feedback |

## 9. Acceptance Criteria
- **AC-01 (`BR-01`, `BR-05`, `FN-01`, `FN-04`):** **Given** valid credentials for an enabled account and local sign-in enabled, **When** Sign In is submitted, **Then** the API returns 200, session is established with existing role, confirmation appears and modal closes.
- **AC-02 (`BR-03`, `BR-06`, `FN-03`):** **Given** invalid credentials or disabled account, **When** login is attempted, **Then** the API returns 401, generic credential error appears and retry is possible.
- **AC-03 (`BR-01`, `FN-01`):** **Given** missing or malformed fields, **When** submitted, **Then** browser blocks invalid input or direct API rejects with 400.
- **AC-04 (`BR-02`, `FN-01`):** **Given** local provider disabled, **When** valid credentials are submitted, **Then** API returns 400 and no new session is established.
- **AC-05 (`BR-04`, `FN-03`):** **Given** an in-flight submission, **When** user attempts to click Sign In again, **Then** button remains disabled until request settles.
- **AC-06 (`FN-02`):** **Given** a password entered, **When** visibility is toggled, **Then** masking changes without altering the value.

## 10. Test Cases & Traceability Matrix
| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-01` | AC-01 / BR-05 | Valid login | Integration + UI | Submit valid credentials; inspect session and modal | 200, existing role, cookie, confirmation, modal closes | Pending |
| `TC-02` | AC-02 / BR-03, BR-06 | Invalid/disabled account | Integration + UI | Submit wrong password, unknown email and disabled account separately | 401, generic feedback, retry possible | Pending |
| `TC-03` | AC-03 / BR-01 | Invalid input | API + UI | Submit blank fields and malformed email | Browser blocks / API 400 | Pending |
| `TC-04` | AC-04 / BR-02 | Provider disabled | Unit | Disable LOCAL policy; invoke login | Bad request; no tokens | Pending |
| `TC-05` | AC-05 / BR-04 | Duplicate click | UI | Delay response; click submit repeatedly | Disabled while pending; restored after completion | Pending |
| `TC-06` | AC-06 / FN-02 | Password visibility | UI | Toggle control twice | Value unchanged; masking restored | Pending |

Existing backend tests cover the successful login, incorrect password and local-provider policy paths; see linked backend document. Existing frontend tests cover 401 error rendering and modal state reset on close (see linked frontend document). The matrix above includes additional proposed verification cases. No tests executed during this review.

## 11. Dependencies & Assumptions
- **Upstream Flows:** Account creation with a usable password; account activation/enablement.
- **Downstream Flows:** Authenticated API access and role-specific navigation; MEMBER onboarding where applicable.
- **External Integrations:** None required for local credential verification; Google is outside this scope.
- **Assumptions:** Backend and browser cookie configuration are compatible with deployment origin; no KPI targets or production verification results supplied.

## 12. Glossary *(Optional)*
| Term | Definition |
| :--- | :--- |
| MEMBER | Basic account role prior to marketplace role onboarding. |
| Session | Client auth state plus backend-issued access and refresh credentials. |
