# Bugfix Technical Document: Anchor Availability Calendar to Server Today

- **PR Link / Ticket:** [PR #73](https://github.com/Advertisement-Market/advertisement/pull/73)
- **Author:** @AshuLaley
- **Date:** 2026-12-01
- **Module / Package:** `frontend/src/pages/OwnerDashboard`

---

## 1. Overview & Problem Statement

The Owner Dashboard availability calendar (`CalendarPage` in `OwnerDashboard.jsx`) initialized its
displayed month and year from the **browser clock** (`new Date()`). Every other part of the
calendar — the past-date guard, the "today" highlight, the quick-block `min` bounds — is anchored
to the **server's `today`** (Asia/Kolkata), which the component fetches from
`getListingAvailability`.

Because the grid opened on the client month while the rest of the component reasoned about the
server date, the two could disagree. Once the real date rolled past the month an owner was viewing
(for example into December 2026), the grid rendered a different month than the server reference. This
also meant owners in a timezone ahead of or behind the server could open the calendar on the wrong
month.

The mismatch surfaced in CI: two grid-cell selection tests in `CalendarPage.test.jsx`, which mock
the server `today` to `2026-11-06` and click November cells, began failing once the CI clock passed
into December — the November cells were no longer rendered, so the clicks produced no staged
selection. The failure is date-driven and blocks every open pull request, not just one feature.

## 2. Fix

In the calendar hydrate effect, immediately after the fetched server `today` is stored, the visible
month and year are set from that same value instead of the client clock:

- `data.today` (`YYYY-MM-DD`) is split into year and month; when both parse as finite numbers,
  `setYear` / `setMonth` anchor the grid to the server month (`month` is zero-based).
- The block is guarded, so a missing or malformed `today` leaves the existing client-derived month
  untouched (the prior behaviour).

There is no API, data-shape or prop change — it is one small block inside the existing `.then`
handler.

## 3. Impact & Scope

- **Owners whose browser date matches the server:** no visible change.
- **Owners in a different timezone / on a stale date:** the calendar now opens on the correct
  (server) month, consistent with the past-date logic already in place.
- **CI:** the date-sensitive `CalendarPage` tests become deterministic — they pass regardless of the
  wall-clock date on the runner.

## 4. Verification

| Test / Check | Command | Result |
| :--- | :--- | :--- |
| Full frontend suite | `cd frontend; npx vitest run` | 344 / 344 passed |
| Formatting | `cd frontend; npx prettier --check src/pages/OwnerDashboard/OwnerDashboard.jsx` | clean |
| Lint | `cd frontend; npx eslint src/pages/OwnerDashboard/OwnerDashboard.jsx` | 0 errors |

The two previously failing tests — "selects all dates in between on clicking two dates and stages
them for save" and "preserves multi-cell drag selection across mouseup and trailing click" — now
pass, and no longer depend on the current month matching the mocked server date.
