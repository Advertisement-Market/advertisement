# Frontend Technical Document: Remove Email OTP from Registration Flows

- **PR Link / Ticket:** #120 (closes #100)
- **Author:** @AshuLaley
- **Date:** 2026-12-11
- **Module / Route:** `frontend/src/pages/OwnerRegister`, `frontend/src/pages/AdvertiserRegister`, `frontend/src/pages/AgencyRegister`

---

## 1. Overview & User Journey

- **User Persona:** Billboard Owner, Advertiser, and Agency applicants completing registration.
- **Problem:** Every registration flow forced the applicant to verify their email address with a one-time password before proceeding. That step is redundant now that Google / Gmail sign-in already verifies the user's email, and it added friction to sign-up.
- **User Flow (after this change):**
  1. The applicant opens the registration wizard.
  2. In Step 1 they enter their mobile number and verify it with the mobile OTP (unchanged).
  3. They enter their email address, which is now accepted directly as the login ID — no OTP step.
  4. They continue through the remaining steps as before.
- **Key UX Objective:** Shorten sign-up by one verification round-trip while keeping mobile verification intact.

---

## 2. Component Hierarchy & Architecture

- **Removed UI:**
  - Owner Step 1 (`OwnerRegister/steps.jsx`): the email `OtpBoxes` control in both the new-signup branch and the signed-in branch.
  - Advertiser and Agency Step 1 (`AdvertiserRegister/steps.jsx`, `AgencyRegister/steps.jsx`): the "Verify Email via OTP" `OtpVerify` control.
- **Retained UI:**
  - The email input field itself (still required, still the login ID).
  - The mobile `OtpBoxes` / `OtpVerify` controls in all three flows.
- **Component Tree (Mermaid):**
  ```mermaid
  graph TD
      Step1[Registration Step 1]
      Step1 --> Mobile[Mobile Number + OtpBoxes/OtpVerify]
      Step1 --> Email[Email Address field only]
      Step1 --> Name[Name fields]
      Step1 --> Password[Password section - new signups]
  ```

---

## 3. State Management & Data Flow

- **Global Contexts Consumed:** `RegisterContext` (draft field state), `AuthProvider` (signed-in user), `ToastProvider` (toasts).
- **Owner flow:** the `f_emailVerified` draft flag is no longer set, read, or gated on. The `validate()` function in `OwnerRegister/steps.jsx`'s companion `OwnerRegister.jsx` keeps the email-format and length checks but drops the "verify your email with OTP" guard. The `f_phoneVerified` flag and its reset-on-edit behaviour are untouched.
- **Advertiser / Agency flows:** the email `OtpVerify` was local component state only (it never wrote to the draft), so removing it needs no validation change.
- **Shared widget:** `OwnerRegister/widgets.jsx` `OtpBoxes` stays generic (channel-aware) and continues to serve the mobile channel.

---

## 4. API Integration & Network Handling

- **API Endpoints Consumed:** None changed. The email OTP was a front-end-only demo control (`OtpVerify` accepted the static demo code `123456`) with no backend verification endpoint, so there is no server contract to update.
- **Client Module:** No changes to API client modules.
- **State Handling:** Not applicable — this change only removes a client-side control; no new loading, empty, error, or unauthorized states are introduced.

---

## 5. UI Evidence & Visual Review

The signed-in Owner Step 1 now shows the email field with the hint "Linked to your account." and no email OTP button, while the "Send OTP to verify mobile" button remains. A before/after screenshot of Step 1 is attached to PR #120.

| Breakpoint | Before | After |
| :--- | :--- | :--- |
| **Desktop (> 1024px)** | Email field with "verify your email" OTP control | Email field only, mobile OTP retained |
| **Tablet (768px - 1023px)** | Same control stacked | Same simplified layout |
| **Mobile (< 768px)** | Same control stacked | Same simplified layout |

---

## 6. Accessibility & Responsive Design

- [x] Keyboard navigation verified — removing the OTP control shortens the tab order; the email input and mobile OTP remain fully operable by keyboard.
- [x] Accessible form elements — the email `<input>` keeps its associated `<label>` and required marker.
- [x] Color contrast — unchanged; no new colors introduced.
- [x] Mobile viewport — Step 1 renders without horizontal overflow after the control removal.

---

## 7. Verification & Testing Evidence

- **Automated Tests:** Updated the Owner register specs (`OwnerRegister.test.jsx`, `OwnerRegister.scenarios.test.jsx`) to drop email-OTP interactions and the `f_emailVerified` persistence/gating assertions, and to assert the email OTP control is no longer rendered. The full register suites pass — 88 tests across `OwnerRegister`, `AdvertiserRegister`, and `AgencyRegister`.
- **Lint / Format:** `npx prettier --check` and `npx eslint` are clean on all modified files.
- **Manual Verification Steps:**
  1. Run the frontend dev server and open `http://localhost:5173/owners/register`.
  2. Confirm Step 1 shows the email field with no email OTP button.
  3. Confirm "Send OTP to verify mobile" is still present and functional.
- **Console / Network Check:** No new console errors or network requests introduced.
