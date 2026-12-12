# Frontend Technical Document: My Listings Creative Status Display (Lifecycle Stepper)

- **PR Link / Ticket:** Advertisement-Market/advertisement#128
- **Branch:** `feat/listing-status-stepper`
- **Date:** 2026-12-12
- **Module / Package:**
  - `frontend/src/pages/OwnerDashboard/ListingStatusStepper.jsx`
  - `frontend/src/pages/OwnerDashboard/ownerDashboardUtils.js`
  - `frontend/src/pages/OwnerDashboard/OwnerDashboard.jsx`
  - `frontend/src/pages/OwnerDashboard/OwnerDashboard.css`

---

## 1. Overview & Business Requirements

- **Goal:** Replace the flat coloured text chip in each My Listings card with a creative, visual lifecycle display so a billboard owner can see where a listing stands at a glance, and surface state-appropriate actions.
- **User Impact:**
  - **Billboard Owners** now see a **Draft → Pending → Active** progress stepper on every listing card. Completed stages are filled, the current stage is highlighted, and later stages are muted — the listing's position in its lifecycle is obvious without reading a label.
  - A **rejected** or **suspended** listing turns the final stage into a red error node labelled "Rejected" / "Suspended", shown alongside the existing reason line.
  - Actions adapt to the state: **Draft** → Continue + Submit for review; **Pending** → view only; **Active** → Edit + Boost; **Rejected** → reason + Edit & resubmit; **Suspended** → contact-support note. (Delete stays available on every state.)
- **Core Requirements Addressed (issue #106):**
  1. Replace the flat chip with a creative/visual status display (lifecycle stepper).
  2. Reflect the real backend state (`DRAFT` / `PENDING_APPROVAL` / `ACTIVE` / `REJECTED` / `SUSPENDED`).
  3. State-appropriate actions per stage.
  4. Accessible — not colour alone; every node pairs an icon with a label, and the stepper exposes a single screen-reader summary.

---

## 2. Status mapping — `getListingLifecycle(status)`

A pure helper in `ownerDashboardUtils.js` maps a backend `BillboardStatus` to a three-stage model, so both the stepper and the card actions read from one source:

```js
getListingLifecycle('PENDING_APPROVAL')
// {
//   steps: [
//     { key: 'draft',   label: 'Draft',   state: 'done' },
//     { key: 'pending', label: 'Pending', state: 'current' },
//     { key: 'active',  label: 'Active',  state: 'upcoming' },
//   ],
//   status: 'PENDING_APPROVAL', error: null, action: 'view', summary: 'Pending review',
// }
```

- Stage index: `DRAFT` → 0, pending states → 1, `ACTIVE`/`REJECTED`/`SUSPENDED` → 2.
- Each step's `state` is `done` (before current), `current` (at the stage), or `upcoming` (after).
- For `REJECTED` / `SUSPENDED`, the final node's `state` becomes `error` and its label becomes "Rejected" / "Suspended" (replacing "Active").
- `action` is `submit` / `view` (pending) / `manage` (active) / `resubmit` (rejected) / `contact` (suspended). It **defaults to `submit`**, so an unknown status — which already falls back to the Draft stage for `steps`/`summary` — also gets the Draft action, rather than inconsistently reporting `manage`.
- Input is upper-cased and trimmed; pending aliases (`PENDING_VERIFICATION`, `UNDER_REVIEW`) and active aliases (`AVAILABLE`, `BOOKED`) are handled; null/unknown falls back to the draft stage.

---

## 3. Component — `ListingStatusStepper`

- Renders the three stages as circular nodes joined by connector bars. Connectors fill (green) once the preceding node is `done`.
- **Stage-specific glyphs** convey state without relying on colour: a completed stage shows a check; otherwise each stage shows its own icon (Draft → pencil, Pending → clock, Active → broadcast). The final node turns into a cross (rejected) or a ban sign (suspended). Each node also shows its text label below.
- **Accessibility:** the container is `role="img"` with `aria-label="Listing status: <summary>"` (e.g. "Listing status: Rejected"), so assistive tech reads one concise status instead of three disconnected labels.
- **Colours:** green `#1d9e75` for completed stages, amber `#b45309`/`#fef3c7` for the current (pending) node, red `#b91c1c` for the error node, muted grey for upcoming stages.

### Card integration (`OwnerDashboard.jsx`)

The flat `<span>` chip in `listing-card-full` is replaced by `<ListingStatusStepper status={l.status} />`. The card reads `getListingLifecycle(l.status).action` — the **same helper the stepper uses** — as the single source of truth for which buttons render, instead of re-deriving the status-to-stage mapping locally. The action row is gated on that `action`:

| State | Actions |
| --- | --- |
| Draft | Continue, Submit for Review, Delete |
| Pending | "In review — view only" note, Delete |
| Active | Edit, Boost, Delete |
| Rejected | reason line + Edit & Resubmit, Delete |
| Suspended | reason line + "Contact support to restore" note, Delete |

`getListingStatusBadge` is retained — it still drives the compact chip in the Overview "recent listings" list.

**Alignment across cards.** The stepper and the status-specific buttons are laid out as a right-anchored column (`.lcf-actions` → `flex-direction: column; align-items: flex-end`): the stepper sits on its own row above the buttons (`.lcf-action-row`). Because the stepper is a fixed width (three 56px nodes + two 18px connectors) and is pinned to the card's right edge, every card's stepper shares the same left/right edge and the `Draft → Pending → Active` nodes line up vertically down the list — regardless of which (variable-width) action buttons render for each status. Previously the stepper shared one wrapping row with those buttons, so differing button widths pushed each card's stepper to a different horizontal position.

---

## 4. Testing

- `ownerDashboardUtils.test.js` — `getListingLifecycle` across every state (draft, pending + aliases, active + aliases, rejected, suspended), case/whitespace tolerance, and the null/unknown fallback.
- `ListingStatusStepper.test.jsx` — renders the three stages, exposes the accessible summary, marks current vs. upcoming nodes, and turns the final node into a labelled "Rejected" error node with a visible glyph (not colour alone).
- Full `test:coverage` suite: 410/410 pass. Prettier `--check` and ESLint clean.

---

## 5. Notes & Follow-ups

- The stepper lives in the compact card row. A future enhancement could add the Option C mini-timeline (milestone history with dates) in an expanded card view, reusing the same `getListingLifecycle` model.
- Boost remains a client-side demo action (toast) as before; this PR only narrows when it is shown (Active listings), it does not change its behaviour.
