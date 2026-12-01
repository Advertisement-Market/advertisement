# Frontend Technical Document: Self-Contained AuthModal Styling, Accessibility, & Shared Toast Resilience

- **PR Link / Ticket:** [PR #75](https://github.com/Advertisement-Market/advertisement/pull/75)
- **Author:** @vedant
- **Date:** 2026-12-01
- **Module / Route:** `frontend/src/features/auth/AuthModal`, `frontend/src/components/ui/Toast`, `frontend/src/pages/OwnerRegister`, `frontend/src/pages/Browse`, `frontend/src/pages/BrowseAgencies`, `frontend/src/pages/Landing`, `frontend/src/pages/OwnerHome`, `frontend/src/pages/AgencyHome`

---

## 1. Overview & User Journey

- **User Persona:** Unauthenticated / Anonymous Billboard Owner navigating directly to **List your Billboard** (`/register/owner`) without signing up beforehand via **Join Free**, as well as visitors interacting with `AuthModal` and `<Toast />` across public routes.
- **Problem Statement:**
  1. `AuthModal` rendered `<div className="modal-overlay auth-modal">` and `<button className="modal-close">&times;</button>` unconditionally in the DOM even when `view === null`.
  2. Modal styling was duplicated unevenly across `Landing.css`, `Browse.css`, `BrowseAgencies.css`, and `AdvertiserHome.css`, while `OwnerRegister.css`, `OwnerHome.css`, and `AgencyHome.css` had no `AuthModal` rules at all—causing `AuthModal` on `/register/owner` to render flat inside normal document flow underneath the wizard.
  3. Shared `<Toast />` threw if rendered outside `<ToastProvider>`, `OwnerRegister.jsx`, `Browse.jsx`, and `BrowseAgencies.jsx` lacked `<Toast />` mounts, and `OwnerHome.css` / `AgencyHome.css` defined `.toast` at `z-index: 300` (behind `.modal-overlay` at `z-index: 500`).
- **Key Objectives:**
  - Unmount `AuthModal` completely when `view === null` (`if (!open) return null;`) with accessible focus management (`aria-labelledby` via `useId()`, field-first focus, `Tab`/`Shift+Tab` boundary trap, focus return, and `Escape` error cleanup).
  - Extract a single self-contained `AuthModal.css` scoped strictly under `.modal-overlay.auth-modal` (preserving page modals like `Browse`'s `CompareModal` and in-page forms) and clean up redundant modal rules from `OwnerRegister.css`, `Landing.css`, `Browse.css`, and `BrowseAgencies.css`.
  - Make shared `<Toast />` tolerate a missing `ToastProvider`, mount `<Toast />` cleanly on `OwnerRegister`, `Browse`, and `BrowseAgencies`, and align `.toast` `z-index` to `600` on `OwnerHome` and `AgencyHome` (above `.modal-overlay` `500`).

---

## 2. Component Hierarchy & Architecture

- **New Stylesheet & Test Files:**
  - `frontend/src/features/auth/AuthModal/AuthModal.css`: Self-contained `AuthModal` stylesheet (portal-themed `--auth-accent` indigo/gold defaults + teal overrides for `.owner-register-page`, `.owner-home-page`, `.browse-agencies-page`; `@keyframes abAuthModalFadeIn` / `abAuthModalDialogIn` without `forwards`; `@media (prefers-reduced-motion: reduce)`; WCAG AA `--ink-soft: #646d7a`; responsive `@media (max-width: 600px)` padding & single-column `.form-row`).
  - `frontend/src/components/ui/Toast/Toast.test.jsx`: Unit coverage for missing-provider tolerance (`null` render) and active `ToastProvider` message/className rendering.
- **Modified Components & Stylesheets:**
  - `frontend/src/features/auth/AuthModal/AuthModal.jsx`: Imported `./AuthModal.css`, added conditional unmount (`if (!open) return null;`), `useId()` heading association across all 4 views, `[open]` focus capture/restoration, boundary-only `Tab`/`Shift+Tab` trap, and root-cause `handleClose()` error clearing on `Escape`.
  - `frontend/src/components/ui/Toast/Toast.jsx`: Read `ToastContext` directly via `useContext`, returning `null` if no `ToastProvider` is mounted, and added optional `className` prop.
  - `frontend/src/pages/OwnerRegister/OwnerRegister.jsx` & `OwnerRegister.css`: Mounted `<Toast />` directly inside `<div className="auth-toast-slot">` (`display: contents;`, `.toast` at `bottom: 84px; z-index: 9999`), without requiring a per-page `ToastContext` guard, and removed duplicate modal CSS.
  - `frontend/src/pages/Browse/Browse.jsx` & `BrowseAgencies.jsx`: Mounted `<Toast />` alongside `<AuthModal submitVariant="primary" />`.
  - `frontend/src/pages/Landing/Landing.css`, `Browse.css`, `BrowseAgencies.css`: Removed redundant `AuthModal`-only CSS blocks while preserving `CompareModal` and in-page forms.
  - `frontend/src/pages/OwnerHome/OwnerHome.css` & `AgencyHome.css`: Raised `.toast` `z-index` from `300` to `600` so toasts remain visible above `.modal-overlay.auth-modal` (`500`).
  - `frontend/src/pages/OwnerRegister/OwnerRegister.test.jsx`: Verified closed-state DOM unmount, initial `INPUT` focus, `.auth-error-alert` + `.auth-toast-slot .toast.show`, input/error reset on reopen, `login` ↔ `register` view switch, `Tab`/`Shift+Tab` boundaries on both views, and focus return.

- **Component & Stacking Flow (Mermaid):**
  ```mermaid
  graph TD
      App["App.jsx (#root isolation: isolate)"]
      App --> Providers["AuthProvider + ToastProvider + AuthModalProvider"]
      Providers --> PublicPages["Landing / Browse / BrowseAgencies / Role Homes"]
      Providers --> OwnerReg[".owner-register-page"]
      PublicPages --> AuthCSS["AuthModal (.modal-overlay.auth-modal z-500, self-contained AuthModal.css)"]
      PublicPages --> PageToast["Toast (z-600 above z-500 overlay)"]
      OwnerReg --> RegShell["RegisterShell (wizard .toast bottom: 28px, z-9998)"]
      OwnerReg --> RegAuth["AuthModal (.modal-overlay.auth-modal z-500, null when view === null)"]
      OwnerReg --> Slot[".auth-toast-slot (display: contents) -> Toast (bottom: 84px, z-9999)"]
  ```

---

## 3. State Management & Data Flow

- **Global Contexts Consumed:**
  - `AuthModalContext` (`view`, `close`, `setView`): Single source of truth `const open = view !== null;` drives conditional rendering, keyboard trap, and focus lifecycle.
  - `ToastContext` (`ToastProvider` in `App.jsx`): Consumed defensively by `<Toast />` itself via `useContext(ToastContext)` (returns `null` when absent while `useToast()` stays strict for imperative callers).
- **Form State & Focus Lifecycle:**
  - Unmounting `AuthModal` on `view === null` emits zero DOM when closed and resets uncontrolled form inputs cleanly on reopen.
  - `LoginView`, `RegisterView`, `SuccessView`, and `GateView` each render a single `<h3>` with `id={headingId}`, matched by `aria-labelledby={headingId}` on `<div role="dialog" aria-modal="true">`.
  - Focus effect (`[open]` dependency only) skips `login` ↔ `register` transitions, captures `document.activeElement` when opening, focuses the first form field (falling back to non-close button/link or modal container), and restores focus safely on close.

---

## 4. API Integration & Network Handling

- **Triggered Auth Flows Covered:**
  - `POST /api/auth/login` (401 inline alert + `useToast()` error surfaced in `<Toast />`).
  - `POST /api/auth/google` (Google login success/error toast).
  - `POST /api/onboarding/owner` / `POST /api/auth/register/owner` (409 `EMAIL_ALREADY_EXISTS` and `ALREADY_REGISTERED` recovery opening `AuthModal`).
- **State Handling Matrix:**
  - [x] **Closed State (`view === null`):** `AuthModal` returns `null`; zero stray DOM nodes rendered below forms/wizards.
  - [x] **Open State (`view !== null`):** Fixed viewport backdrop (`z-index: 500`), centered dialog (`max-height: 90dvh`, `overscroll-behavior: contain`) across all 7 routes.
  - [x] **Error State (401 / Auth Failure):** Inline `role="alert"` banner inside `.modal` plus `<Toast />` (`z-index: 600` on public/home routes, `9999` at `bottom: 84px` on `OwnerRegister`) above overlay (`z-index: 500`).
  - [x] **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` sets `animation: none`.

---

## 5. UI Verification & Scope Boundaries

| Breakpoint / Context | Verification Focus | Status |
| :--- | :--- | :--- |
| **Desktop (`> 600px`)** | `/register/owner` closed steps 1–7, open modal centering/blur, `<Toast />` (`bottom: 84px; z-index: 9999`) above backdrop (`z-index: 500`) | Automated DOM tests verified; **Live visual pass pending before merge** |
| **Mobile (`<= 600px`)** | Modal padding `28px 20px`; single-column `.form-row`; `.reg-nav` static in-flow (no sticky footer conflicting with `bottom: 84px`) | Verified in `AuthModal.css`; **Live visual pass pending before merge** |
| **All Public & Role Home Routes** | Shared `AuthModal.css` specificity over page styles; `<Toast />` mounted on `Browse` & `BrowseAgencies`; `z-index: 600` on `OwnerHome` & `AgencyHome` | Code/build verified; **Live visual pass pending before merge** |

### Pre-Merge Manual Browser Checklist
- [ ] `/register/owner`, `/`, `/advertisers`, `/owners`, `/agencies`, `/browse`, `/agencies-browse` (desktop & `<= 600px`): inspect open `AuthModal` centering, backdrop blur, accent theme, `z-index` toast stacking above backdrop, and mobile wrapping.

- **Deferred Scope:** Body scroll-lock coordination across all modal and drawer consumers remains intentionally out of scope for this PR.

---

## 6. Accessibility & Responsive Design

- [x] Keyboard navigation verified (`Tab` / `Shift+Tab` wrapped strictly at dialog boundaries in both `LoginView` and `RegisterView`; `Escape` closes and clears errors; focus captured on open to first input — falling back to CTA/dialog — and restored to trigger on close).
- [x] Accessible dialog semantics (`role="dialog"`, `aria-modal="true"`, dynamic `useId()` `aria-labelledby` matched to the single `<h3>` rendered per active view, explicit `type="button"` and `aria-label="Close"`).
- [x] Color contrast compliant with WCAG AA (`--ink-soft: #646d7a` verified at `4.98:1` on `--cream` `#f6fafe` and `5.22:1` on `--white`).
- [x] Responsive modal spacing (`@media (max-width: 600px)` padding adjustment, single-column `.form-row`, and `max-height: 90dvh`).

---

## 7. Verification & Testing Evidence

- **Formatting (`Prettier`):** `npm --prefix frontend run format:check` ➔ Passed (`All matched files use Prettier code style!`).
- **Linter (`ESLint`):** `npm --prefix frontend run lint` ➔ Passed (0 errors, 0 warnings).
- **Targeted Tests (`Vitest`):** `OwnerRegister.test.jsx` (`37 / 37 passed`) and `Toast.test.jsx` (`2 / 2 passed`).
- **Full Frontend Suite (`Vitest`):** `npm --prefix frontend test -- --run` ➔ **21 / 22 files passed (346 / 348 tests passed)**; 2 pre-existing date-anchored assertions in `src/pages/OwnerDashboard/CalendarPage.test.jsx` expect `2026-11-*` dates while the current calendar month is `2026-12-*` (independently verified on unmodified `master` `d2dd783`, which fails identically with `15 passed | 2 failed`).
- **Production Build:** `npm --prefix frontend run build` ➔ Passed (`524ms`, bundle CSS reduced by `8.19 kB` via deduplication).
