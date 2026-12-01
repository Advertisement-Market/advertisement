# Frontend Technical Document: Fix AuthModal Unstyled Document-Flow Rendering & Accessibility on OwnerRegister

- **PR Link / Ticket:** [PR #75](https://github.com/Advertisement-Market/advertisement/pull/75)
- **Author:** @vedant
- **Date:** 2026-12-01
- **Module / Route:** `frontend/src/features/auth/AuthModal`, `frontend/src/pages/OwnerRegister` (`/register/owner`)

---

## 1. Overview & User Journey

- **User Persona:** Unauthenticated / Anonymous Billboard Owner navigating directly to **List your Billboard** (`/register/owner`) without signing up beforehand via **Join Free**.
- **Problem Statement:**
  1. `AuthModal` always rendered `<div className="modal-overlay auth-modal">` and its `<button className="modal-close">&times;</button>` unconditionally in the DOM even when `view === null`.
  2. Unlike `Landing.css`, `Browse.css`, `BrowseAgencies.css`, and `AdvertiserHome.css`, `OwnerRegister.css` lacked styles for `.modal-overlay`, `.modal`, `.modal-close`, `.tab-bar`, `.tab-btn`, `.btn-primary`, `.btn-amber`, `.form-submit`, and `.form-footer`, as well as modal tokens (`--ink-soft`, `--ink-mid`, `--gold-dim`, `--border-cream`).
  3. Whenever `AuthModal` opened in the anonymous wizard flow (e.g., session expiry `openLogin()` via `SessionExpiryBridge` or existing-email recovery `EMAIL_ALREADY_EXISTS`), the entire login UI rendered flat in normal HTML document flow beneath `<RegisterShell>` instead of appearing as a centered floating overlay dialog.
  4. `OwnerRegister.jsx` did not mount global `<Toast />`, so `AuthModal` feedback (`useToast().showToast(...)`) and session-expiry messages never surfaced visually on `/register/owner`.
- **Key Objectives:**
  - Unmount `AuthModal` completely when `view === null` (`if (!open) return null;`) with full Rules-of-Hooks safety.
  - Add accessible keyboard focus management (`aria-labelledby` via `useId()`, initial focus on first field rather than `×` or tab buttons, `Tab`/`Shift+Tab` focus trapping at dialog boundaries, focus restoration on close) and clear stale login/register errors cleanly when closing via `Escape`.
  - Keep `<AuthModal />` inside page-scoped CSS wrappers (preserving `Landing`, `Browse`, `BrowseAgencies`, and `AdvertiserHome` styles) while adding strictly scoped `.modal-overlay.auth-modal` styling and global `<Toast />` support inside `OwnerRegister`.

---

## 2. Component Hierarchy & Architecture

- **Modified Components & Stylesheets:**
  - `frontend/src/features/auth/AuthModal/AuthModal.jsx`: Added conditional unmount (`if (!open) return null;`), `useId()` heading association, `[open]` focus capture/restoration, boundary-only `Tab`/`Shift+Tab` trap, and root-cause `handleClose()` error clearing on `Escape`.
  - `frontend/src/pages/OwnerRegister/OwnerRegister.jsx`: Safely mounted global `<Toast />` (guarded by `ToastContext`) inside `<div className="auth-toast-slot">` alongside `<AuthModal submitVariant="primary" />`.
  - `frontend/src/pages/OwnerRegister/OwnerRegister.css`: Added top-level `@keyframes abAuthModalFadeIn` / `abAuthModalDialogIn` (with `prefers-reduced-motion: reduce`), scoped modal tokens (`--ink-soft: #646d7a` for WCAG AA contrast on both `--cream` `#f6fafe` and `--white`), `.auth-toast-slot .toast` offset (`bottom: 84px; z-index: 9999`), and strictly scoped `.modal-overlay.auth-modal` rules synced with `Landing.css#L2328-2374` and `Landing.css#L2579-2757`.
  - `frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx`: Added unit/DOM tests covering closed unmount state, initial focus on first input, error alert + `.auth-toast-slot .toast` rendering, input/error reset on close & reopen, `login` ↔ `register` view switch, `Tab`/`Shift+Tab` trap boundaries, and focus return.

- **Component & Stacking Flow (Mermaid):**
  ```mermaid
  graph TD
      App["App.jsx (#root isolation: isolate)"]
      App --> Providers["AuthProvider + ToastProvider + AuthModalProvider"]
      Providers --> Page[".owner-register-page (block, no stacking context)"]
      Page --> Shell["RegisterShell (z-100 topbar, z-200 sidebar, wizard .toast at z-9998)"]
      Page --> Modal["AuthModal (.modal-overlay.auth-modal at z-500, null when view === null)"]
      Page --> Slot[".auth-toast-slot (display: contents) -> Toast (bottom: 84px, z-9999)"]
  ```

---

## 3. State Management & Data Flow

- **Global Contexts Consumed:**
  - `AuthModalContext` (`view`, `close`, `setView`): Single source of truth `const open = view !== null;` drives conditional rendering, keyboard trap, and focus lifecycle.
  - `ToastContext` (`ToastProvider` in `App.jsx`): Consumed defensively in `OwnerRegister.jsx` via `useContext(ToastContext)` so `<Toast />` renders whenever `ToastProvider` is active without breaking standalone test mounts.
- **Form State & Focus Lifecycle:**
  - Unmounting `AuthModal` on `view === null` guarantees closed views emit zero DOM and reset uncontrolled form fields on close/reopen.
  - `LoginView`, `RegisterView`, `SuccessView`, and `GateView` bind `id={headingId}` to `<h3>`, matched by `aria-labelledby={headingId}` on `<div role="dialog" aria-modal="true">`.
  - Focus effect (`[open]` dependency only) skips `login` ↔ `register` view transitions, stores `document.activeElement` only when transitioning open, targets the first input (falling back to non-close button/link or modal container), and restores focus safely if the trigger remains in `document`.
  - `@keyframes abAuthModalFadeIn` and `abAuthModalDialogIn` intentionally omit `forwards` so `.modal` does not retain a permanent `transform` stacking context after entry animation completes.

---

## 4. API Integration & Network Handling

- **Triggered Auth Flows Covered:**
  - `POST /api/auth/login` (401 inline alert + `useToast()` error surfaced in `.auth-toast-slot .toast`).
  - `POST /api/auth/google` (Google login success/error toast).
  - `POST /api/onboarding/owner` / `POST /api/auth/register/owner` (409 `EMAIL_ALREADY_EXISTS` and `ALREADY_REGISTERED` recovery opening `AuthModal`).
- **State Handling Matrix:**
  - [x] **Closed State (`view === null`):** `AuthModal` returns `null`; zero stray DOM nodes rendered below wizard.
  - [x] **Open State (`view !== null`):** Fixed viewport backdrop (`z-index: 500`), centered dialog (`max-height: 90dvh`, `overscroll-behavior: contain`).
  - [x] **Error State (401 / Auth Failure):** Inline `role="alert"` banner inside `.modal` plus global `<Toast />` at `bottom: 84px; z-index: 9999` above overlay without overlapping `RegisterShell`'s wizard toast (`bottom: 28px; z-index: 9998`).
  - [x] **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` sets `animation: none`.

---

## 5. UI Verification & Scope Boundaries

| Breakpoint / Context | Verification Focus | Status |
| :--- | :--- | :--- |
| **Desktop (`> 600px`)** | `/register/owner` closed steps 1–7, open modal centering/blur, `<Toast />` (`bottom: 84px; z-index: 9999`) above backdrop (`z-index: 500`) | Automated DOM tests verified; **Live visual pass pending before merge** |
| **Mobile (`<= 600px`)** | Modal padding reduced to `28px 20px`; `.reg-nav` stays in-flow (no sticky wizard footer or bottom nav conflicting with `bottom: 84px`) | Verified in CSS rules; **Live visual pass pending before merge** |
| **Existing Routes (`Landing`, `AdvertiserHome`, `Browse`, `BrowseAgencies`)** | No `createPortal` used; page-scoped CSS tokens, `z-index: 500`/`600`, and closed-modal unmount verified safe | Code/tests verified; **Live visual pass pending before merge** |

### Pre-Merge Manual Browser Checklist
- [ ] `/register/owner` (desktop & `<= 600px`): verify closed Steps 1–7 have zero stray modal DOM; trigger `openLogin()`, verify centered overlay, backdrop blur, `weight 300` `.sub`/`.form-footer` contrast, `Escape`/`×` focus return, and `.auth-toast-slot .toast` offset/layering above backdrop without overlapping wizard `.toast`.
- [ ] `/` (`Landing`) and `/advertisers` (`AdvertiserHome`) (desktop & `<= 600px`): open Sign In / Register modal, verify layout/styles unchanged and `<Toast />` renders above `.modal-overlay`.
- [ ] `/browse` (`Browse`) and `/agencies` (`BrowseAgencies`) (desktop & `<= 600px`): open Sign In / Register modal, verify styles/colors/layout unchanged.

- **Deferred Follow-up Items (Tracked in `OwnerRegister.css` `Follow-up Note (PR #75)`):**
  1. Extract a shared self-contained `AuthModal.css` across `Landing.css`, `Browse.css`, `BrowseAgencies.css`, `AdvertiserHome.css`, and `OwnerRegister.css`, and mount `<Toast />` in `Browse.jsx` and `BrowseAgencies.jsx` (currently `AuthModal` toasts do not render on those two routes).
  2. Make shared `<Toast />` tolerate a missing `ToastProvider` gracefully (eliminating per-page `ToastContext` guards like `toastCtx` in `OwnerRegister.jsx`).
  3. Evaluate body scroll-lock coordination across all modal and drawer consumers.

---

## 6. Accessibility & Responsive Design

- [x] Keyboard navigation verified (`Tab` / `Shift+Tab` wrapped strictly at dialog boundaries in both `LoginView` and `RegisterView`; `Escape` closes and clears errors; focus captured on open to first input — falling back to CTA/dialog — and restored to trigger on close).
- [x] Accessible dialog semantics (`role="dialog"`, `aria-modal="true"`, dynamic `useId()` `aria-labelledby` matched to the single `<h3>` rendered per active view, explicit `type="button"` and `aria-label="Close"`).
- [x] Color contrast compliant with WCAG AA (`--ink-soft: #646d7a` verified at `4.98:1` on `--cream` `#f6fafe` and `5.22:1` on `--white`).
- [x] Responsive modal spacing (`@media (max-width: 600px)` padding adjustment and `max-height: 90dvh`).

---

## 7. Verification & Testing Evidence

- **Formatting (`Prettier`):** `npm --prefix frontend run format:check` ➔ Passed (`All matched files use Prettier code style!`).
- **Linter (`ESLint`):** `npm --prefix frontend run lint` ➔ Passed (0 errors, 0 warnings).
- **Targeted Tests (`Vitest`):** `npm --prefix frontend test -- src/pages/OwnerRegister/OwnerRegister.test.jsx --run` ➔ **37 / 37 passed** (runs under real `ToastProvider` + `AuthModalProvider`, verifying closed DOM unmount, initial `INPUT` focus, `.auth-error-alert` + `.auth-toast-slot .toast.show`, input/error reset on reopen, `login` ↔ `register` view switch, and `Tab` / `Shift+Tab` boundaries on both views).
- **Full Frontend Suite (`Vitest`):** `npm --prefix frontend test -- --run` ➔ **20 / 21 files passed (344 / 346 tests passed)**; 2 pre-existing date-anchored assertions in `src/pages/OwnerDashboard/CalendarPage.test.jsx` expect `2026-11-*` dates while the current calendar month is `2026-12-*` (independently verified on unmodified `master` `d2dd783`, which fails identically with `15 passed | 2 failed`; no regressions across shared `AuthModal` callers).
- **Production Build:** `npm --prefix frontend run build` ➔ Passed.
