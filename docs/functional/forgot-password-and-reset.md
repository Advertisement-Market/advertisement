# Functional Document: Forgot Password and Password Reset

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Account recovery by email |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2026-12-27 (static source review) |
| Source revision | `e580e88` |
| Linked Backend Technical Doc | [password-reset-backend.md](../backend/password-reset-backend.md) |
| Linked Frontend Technical Doc | [password-reset-frontend.md](../frontend/password-reset-frontend.md) |
| Related PRs / ADRs | [#80 · Password reset](../prs/PR-80-password-reset-otp.md), [#79 · Email delivery](../prs/PR-79-smtp-email-support.md) |

## 2. Overview & Business Purpose

A user who has forgotten a local password can request a code by email and choose a replacement from the sign-in dialog. The user signs in again after the change. The first screen gives the same response for known and unknown addresses to avoid disclosing who has an account.

**Current limitation.** This revision uses a shared demonstration code. It cannot establish that the person resetting a password controls that mailbox. Treat the flow as interim. [PR #80, §8](../prs/PR-80-password-reset-otp.md) records the remaining work.

A useful completion measure would be the share of completed resets followed by successful sign-in. Showing the code screen alone does not establish delivery or completion.

## 3. Scope

### In-Scope

Email request, code entry, password change, refresh-token revocation, error messages and the return to sign-in.

### Out-of-Scope

Changing a known password in settings, re-enabling an account, registration checks and recovery of a Google account.

## 4. User Personas & Role Permissions

| Action | Guest | Member | Owner | Advertiser | Agency | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Open recovery while signed out | Yes | Yes | Yes | Yes | Yes | Yes |
| Receive an email for an enabled account | If eligible | If eligible | If eligible | If eligible | If eligible | If eligible |
| Approve another user's reset in this flow | No | No | No | No | No | No |

The recovery screens are public. The service checks account state without branching on marketplace role. Mail delivery also depends on environment settings.

## 5. Preconditions & Entry Points

Choose **Forgot password?** in the sign-in dialog. The usual journey assumes a user with an enabled account, an accessible mailbox and local sign-in available. A user can select **Back to sign in** from either recovery screen.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Enter email"] --> B{"Input accepted?"}
    B -->|No| C["Correct email"]
    C --> A
    B -->|Yes| D["Show code form"]
    D --> E["Enter code and new password"]
    E --> F{"Reset accepted?"}
    F -->|No| G["Show error"]
    G --> D
    F -->|Yes| H["Update password"]
    H --> I["Return to sign-in"]
```

### 6.2 Step-by-Step Happy Path

1. Enter the account email and choose **Send reset code**. The service requests mail for an enabled account.
2. The dialog displays the entered address and explains that a code is sent if an account exists.
3. Enter the six-digit code and a new password, then select **Reset password**. Both values are checked together.
4. On success the system saves the new password and revokes existing refresh tokens. The dialog returns to sign-in. The user's profile and role stay unchanged.

### 6.3 Business Rules

| Rule ID | Description | Enforcement layer |
| --- | --- | --- |
| BR-01 | A valid email format leads to the same initial response for enabled, disabled and unknown accounts. Only an enabled account is eligible for mail. | API and UI |
| BR-02 | A code must contain six digits. With otherwise valid input, a wrong code and an unavailable account produce the same error. | UI format check and API |
| BR-03 | Passwords must meet the configured length policy, 8–72 characters by default. | UI minimum and API policy |
| BR-04 | A completed reset requires a fresh sign-in. Previous refresh tokens cannot renew sessions. Already issued access tokens may remain valid until expiry. | API and UI |

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Request code | Acknowledge the request without confirming account existence | Dialog and API | Implemented |
| FN-02 | Email dispatch | Send asynchronously when enabled, otherwise record the intent only | Email | Configurable |
| FN-03 | Verify code | Compare with the configured demonstration value | API | Interim |
| FN-04 | Replace password | Save the new credential and return to sign-in | Dialog and API | Implemented |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger condition | Expected system behavior | User-facing message or action |
| --- | --- | --- | --- |
| Invalid email | Missing or malformed input | Stay on the email form | Correct the email address. |
| No message arrives | Unknown or disabled account, mail disabled or delivery failure | The code screen may still appear | Check the entered address. Use **Back to sign in** to restart. |
| Initial request fails | Network error or server error other than 400 | Current UI advances despite the failure | The code screen is not a delivery receipt. |
| Reset rejected | Wrong code or unavailable account | Keep password unchanged and allow correction | “The verification code is invalid or has expired. Please request a new code.” Expiry is not enforced in this revision. |
| Success | Change committed | Return to login | “Password updated. Please sign in with your new password.” |

## 9. Acceptance Criteria

| ID | Rule | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-01 | BR-01 | An unknown but well-formed address | The user requests a code | The normal code screen appears and no mail is sent. |
| AC-02 | BR-02 | An enabled test account | The user submits an incorrect six-digit code | A generic error appears and the original password still works. |
| AC-03 | BR-03 | A valid test request | The password is below the configured minimum | The change is rejected. |
| AC-04 | BR-04 | An enabled local test account | The reset succeeds | Login accepts the new password, rejects the previous one and requires fresh authentication for renewal. |

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test type | Steps | Expected result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01 | Privacy | UI and integration | Compare known and unknown fixture addresses | Same acknowledgment, delivery requested only for the eligible address | Pending |
| TC-02 | AC-02 | Incorrect code | Integration | Reject the code, then sign in with the original password | Sign-in succeeds | Pending |
| TC-03 | AC-03 | Lower bound | Unit and UI | Check seven and eight characters under defaults | Only eight meets the minimum | Pending |
| TC-04 | AC-04 | Completed reset | Integration | Compare old and new sign-in results and inspect prior refresh records | New password works and prior refresh records are revoked | Pending |

Pending indicates that these end-to-end checks were not run for this document. The technical documents distinguish existing tests from manual checks.

## 11. Dependencies & Assumptions

The authentication dialog, account store, email provider and session services participate. The delivery setting can differ between environments. The expected treatment of Google-only accounts remains open in the cited PR.

## 12. Glossary

| Term | Meaning |
| --- | --- |
| OTP | One-time password. The code in this revision lacks single-use enforcement. |
| Refresh token | Credential used to renew access without another sign-in. |
