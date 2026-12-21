# Frontend Technical Document: HomePage Role-Aware CTAs (Quick Win from #97)

- **PR Link / Ticket:** Advertisement-Market/advertisement#138
- **Part of:** Advertisement-Market/advertisement#97 (parent epic Advertisement-Market/advertisement#95)
- **Branch:** `feat/homepage-role-aware-ctas`
- **Date:** 2026-12-21
- **Module / Package:**
  - `frontend/src/pages/Landing/sections/Portals.jsx`
  - `frontend/src/pages/Landing/sections/Hero.jsx`
  - `frontend/src/pages/Landing/sections/CtaDark.jsx`
  - `frontend/src/pages/Landing/sections/MarketplaceSplit.jsx`
  - `frontend/src/data/landing.js`
  - `frontend/src/pages/Landing/sections/roleAwareCtas.test.jsx` (new)

---

## 1. Overview & Business Requirements

- **Goal:** The HomePage call-to-action buttons ignored whether the visitor was signed in. This PR is the frontend-only "role-aware CTAs" slice of issue #97, shipped ahead of the live-metrics and ticker work, which needs new backend endpoints.
- **User Impact:**
  - A signed-in **owner** clicking the owner portal card is no longer sent to the registration wizard. Re-submitting that wizard fails with `409 ALREADY_REGISTERED`; owners now go straight to the new-listing form.
  - Signed-in users no longer see "Sign in to your dashboard" or "Create Free Account". They see a link to their own dashboard instead.
  - The owner card copy now states the real listing cap (20) instead of "unlimited".
- **Out of scope (remaining #97 work):** live counters (`GET /api/home/metrics`), the live ticker (`GET /api/billboards/ticker`) and the `Counter` loading state. These need backend endpoints and ship in a follow-up PR.

---

## 2. Behaviour by visitor

Dashboard routes come from the existing `DASHBOARD_BY_ROLE` map in `lib/routes.js`, which the navbars already use, so every CTA agrees with the navbar.

| Section | Anonymous | Signed in, with a dashboard role | Signed in, no dashboard role |
| :--- | :--- | :--- | :--- |
| Portals: owner card CTA | "List your billboard" → `/owners/register` | OWNER: "Add a new billboard" → `/owners/listings/new`; other roles unchanged | unchanged |
| Hero: sign-in line | "Already on The AdBasket? Sign in to your dashboard" (opens login) | "Signed in as {firstName} · Go to your dashboard →" | "Signed in as {firstName} · Browse billboards →" |
| CtaDark: third button | "Create Free Account" (opens register) | "Open Dashboard" → role dashboard | hidden (they already have an account) |
| MarketplaceSplit: "Bid as Owner" | `/owners` (marketing page) | OWNER: `/owners/dashboard`; other roles `/owners` | `/owners` |

Copy change in `data/landing.js`: "List unlimited billboards with photos" becomes "List up to 20 billboards with photos & video". The cap matches `OwnerListingService.MAX_LISTINGS_PER_OWNER = 20`, and `MediaCategory.VIDEO` is a supported gallery media type.

---

## 3. Implementation notes

- `Portals.jsx`: a small `primaryCta(portal, user)` helper overrides only the owner card's CTA for `role === 'OWNER'`. The static `PORTALS` data stays the single source for every other card.
- `Hero.jsx` / `CtaDark.jsx` / `MarketplaceSplit.jsx` read `useAuth()` and pick the destination. No new context, API call or route was added.

---

## 4. Verification

| Check | Result |
| :--- | :--- |
| New `roleAwareCtas.test.jsx` | 12 / 12 pass (anonymous, OWNER, ADVERTISER and role-less users across all four sections) |
| Full frontend suite (`npm run test:coverage`) | 34 files, 457 / 457 pass |
| `npm run format:check` / `npm run lint` | Clean |
| `npm run build` | Built successfully |
| Manual — running app | Signed-in owner: hero shows "Signed in as Vikram · Go to your dashboard →" (`/owners/dashboard`), owner card shows "Add a new billboard" (`/owners/listings/new`), bottom CTA shows "Open Dashboard", "Bid as Owner" goes to `/owners/dashboard`. After clearing the session, all four revert to the anonymous behaviour. |

---

## 5. Scope boundaries

- The Hero quick pills and the billboard type dropdown (also broken) belong to #98 and are handled in a separate quick-win PR.
- Hardcoded counters (`12,000+`, `180+`), `TICKER_ITEMS`, `FEATURED_LISTINGS` and the agencies list are untouched here. They are covered by #96, #97 and #99.
