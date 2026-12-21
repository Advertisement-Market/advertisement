# PR #140 — Fix the CI-only race in the Owner Profile notification-preference tests

- **Module / Route:** `frontend/src/pages/OwnerDashboard` (Profile tab)
- **Files changed:** `frontend/src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx` (test only)

## Context

The frontend `test:coverage` CI job intermittently failed in
`OwnerDashboard.profileApi.test.jsx` on PRs that do not touch the Owner
Dashboard at all. The most recent failure (on PR #138) was:

> reflects persisted notification preferences — expected true to be false

An earlier CI-only failure in the same file, the "ignores a superseded toggle
response that resolves out of order" case, was patched in PR #125 by tightening
the click/re-render sequence. That fix was correct for what it addressed, but
the underlying race described below was still present. Every failure passed
locally and cleared on a re-run.

## Root cause

The Profile tab starts with hard-coded DEFAULT notification preferences and then
replaces them with the persisted set returned by
`ownerProfileApi.getNotificationPreferences()`:

| Preference | Default (pre-load) | Persisted mock (`PREFS`) |
| :--- | :--- | :--- |
| `newQuoteRequests` | `true` | `true` |
| `tenderBoardMatches` | `true` | `true` |
| `paymentConfirmations` | `true` | `false` |
| `weeklyDigest` | `false` | `false` |

The two sets differ **only** in `paymentConfirmations`. The tests waited on a
checkbox whose value is the same in both sets:

- "reflects persisted notification preferences" waited for *New quote requests*
  to be checked, then synchronously asserted *Payment confirmations* was
  unchecked.
- The PUT, rollback and superseded-toggle cases waited for *Weekly digest* to be
  unchecked before clicking.

Those `waitFor` conditions are satisfied by the defaults on the very first
render. On a fast local machine the mocked GET has normally resolved by then, so
the tests pass. On a slower CI runner with coverage instrumentation, the test
could continue before the GET resolved, and then:

- the follow-up assertion read the default `paymentConfirmations: true`; or
- the toggle was computed from the defaults, so the PUT payload carried
  `paymentConfirmations: true` instead of `false`; and the late GET could then
  overwrite the optimistic state the test was asserting on.

## Change (test only, no component code touched)

- Add a `waitForPersistedPrefs()` helper that waits, inside a single `waitFor`,
  until the GET mock has been called **and** every preference checkbox matches
  `PREFS`. Because `paymentConfirmations` differs from the default, this can only
  pass once the persisted set has actually been applied.
- Use the helper in "reflects persisted notification preferences" before its
  assertions.
- Use the helper in the PUT, rollback and superseded-toggle cases before the
  first click, so every toggle starts from the persisted state.

The profile-field tests were audited and left unchanged: they wait for
`Apex Media Ltd`, a value that only exists after the profile GET resolves.

## Verification

- **Reproduced the race locally** by delaying the mocked prefs GET by 50 ms
  (a temporary local edit, not committed):
  - original file: 3 of 8 failed ("reflects persisted notification
    preferences", "persists a notification toggle via PUT", "ignores a
    superseded toggle response"), matching the CI failures;
  - fixed file: 8 of 8 pass.
- Ran the fixed file 10 times consecutively with no failures, and 5 more times
  under `vitest run --coverage` with all 8 tests passing each time.
- Full frontend CI sequence from `frontend/`: `npm run format:check`,
  `npm run lint`, `npm run test:coverage` (33 files, 445 tests) and
  `npm run build` all pass.

## Notes for maintainers

When a test waits for loaded data, make the `waitFor` condition one that is
false under the component's initial state. Waiting on a value that the defaults
already satisfy passes immediately and leaves the rest of the test racing the
request.
