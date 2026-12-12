# PR #126 — Company phone must be exactly 10 digits

- **Closes:** [Issue #101](https://github.com/Advertisement-Market/advertisement/issues/101)
- **Author:** @AshuLaley
- **Date:** 2026-12-12
- **Modules:** `backend/.../common/validation`, `backend/.../registration/dto`, `backend/.../owner/dto`, `frontend/src/lib`, `frontend/src/features/auth`, `frontend/src/pages/OwnerRegister`

## 1. Problem

The company phone field in owner registration (Step 2 — Business Info) was not
validated properly: it accepted letters and formatting characters and did not
block submission with a clear inline error. Re-raised in the 08 Dec discussion.

This reverses the direction taken for [#44](https://github.com/Advertisement-Market/advertisement/issues/44) /
[PR #57](https://github.com/Advertisement-Market/advertisement/pull/57), which had
deliberately widened the field to allow a country code and spaces. The product
decision is now: **digits only.**

The field renders a greyed-out `+91` prefix, so the value the user types — and the
value stored — is the bare national subscriber number: exactly 10 digits, with no
country code, spaces or separators.

## 2. Expected behaviour (from the issue)

- Permit only digits `0–9`; strip letters, `+`, spaces and `-` on input.
- Validate the length on both client and server.
- Show a clear inline error for invalid input and block submission.
- Keep the frontend placeholder and the backend regex aligned.

## 3. Backend changes

A dedicated pattern was added rather than repurposing the shared `PHONE_OPTIONAL`
(which also backs the owner's personal phone):

```java
public static final String PHONE_DIGITS_OPTIONAL = "^$|^[0-9]{10}$";
public static final String PHONE_DIGITS_MESSAGE = "Enter a valid 10-digit phone number.";
```

It is applied to `companyPhone` on `OwnerRegistrationRequest`,
`OwnerOnboardingRequest` and `OwnerProfileUpdateRequest`. The required personal
mobile (`PHONE`) and the optional personal phone on profile update
(`PHONE_OPTIONAL`) are intentionally left unchanged.

## 4. Frontend changes

- `pages/OwnerRegister/steps.jsx`: the company-phone input strips every non-digit
  on change and caps the value at 10 digits (mirroring the personal-mobile input),
  uses a numeric input mode, and shows the digits-only placeholder
  (`2022223333 or 9876543210`) and hint.
- `lib/validators.js`: `telephone()` now matches `^[0-9]{10}$` — exactly 10 digits —
  and its message is "Enter a valid 10-digit phone number.", mirroring the backend.
- `features/auth/registrationMappers.js`: `phoneOrNull` reduces the company phone to
  its digits before submission, so a stray formatted value never reaches the API.
- `pages/OwnerRegister/OwnerRegister.jsx`: the Step 2 submit gate rejects a company
  phone that is not a valid 10-digit number.

## 5. Verification

| Check | Result |
| :--- | :--- |
| Backend `PhoneValidationTest` | 11 / 11 pass |
| Backend `OwnerProfileServiceTest` / `OwnerProfileControllerTest` | 10 / 10, 13 / 13 pass |
| Backend `RegistrationFlowIntegrationTest` / `OwnerRegistrationPricingPackagesTest` | 14 / 14, 5 / 5 pass |
| Frontend `npm run test:coverage` (full suite) | 398 / 398 pass |
| Frontend Prettier `--check` + ESLint | clean |

New tests assert: non-digit characters are stripped on input and the value is
capped at 10 digits; a 10-digit value (or blank) passes on both tiers; formatted,
separated, letter-bearing, and wrong-length values fail with the new message.

## 6. Scope boundaries

- The owner dashboard profile form has no company-phone input, so no UI there
  needed changing; the profile-update DTO validation was tightened only for
  consistency with registration.
- The required personal mobile continues to use the strict 10-digit `phone()`
  validator on the client and the `PHONE` pattern on the server; it was out of
  scope for this issue.
