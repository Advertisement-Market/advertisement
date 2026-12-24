# PR #140 — Fix CI-only races in the Owner Profile notification-preference tests (and analysis of the Owner Register lost-201 race)

- **Module / Route:** `frontend/src/pages/OwnerDashboard` (Profile tab), `frontend/src/pages/OwnerRegister` (registration wizard)
- **Files changed (test only):**
  - `frontend/src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx`

This PR investigated two independent intermittent CI failures. Part A fixes the
Owner Profile notification-preference tests. Part B documents the root cause of
the Owner Register lost-201 re-login failure; its code change was superseded by
an equivalent fix that merged to `master` first (see Part B, "Resolution"). No
component code is touched.

## Part A — Owner Profile notification preferences

### Context

The frontend `test:coverage` CI job intermittently failed in
`OwnerDashboard.profileApi.test.jsx` on PRs that do not touch the Owner
Dashboard at all. The most recent failure (on PR #138) was:

> reflects persisted notification preferences — expected true to be false

An earlier CI-only failure in the same file, the "ignores a superseded toggle
response that resolves out of order" case, was patched in PR #125 by tightening
the click/re-render sequence. That fix was correct for what it addressed, but
the underlying race described below was still present. Every failure passed
locally and cleared on a re-run.

### Root cause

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

### Change (test only, no component code touched)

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

### Verification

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

## Part B — Owner Register lost-201 re-login

### Context

The "handles lost-201 409 ALREADY_REGISTERED: clears session, opens login modal,
redirects on OWNER login, and clears redirect on non-OWNER login" case in
`OwnerRegister.test.jsx` failed on PR #139, which does not touch the Owner
Register page, and passed on a re-run:

> expected "spy" to be called 2 times, but got 1 times

### Root cause

The test submits the wizard twice. After the first lost-201 response the
component clears the session and the saved draft, the harness then signs in a
different MEMBER account, and the test clicks *Submit for Verification* again.

When an account signs in, `DraftAndAuthSync` intentionally replaces the wizard
data with that account's saved draft, so data entered under one identity never
carries over to another. The draft had already been cleared, so the wizard was
reset and `f_termsAccept` became false. The second submit therefore stopped at
"Please accept the Terms of Service to continue." and never reached
`onboardOwner`, so `clearSessionLocal` was called only once.

The harness applied the sign-in with a plain state update outside `act()`. The
test passed only when the click ran before React committed that update, while
the wizard still held the earlier data. On a slower CI runner the update
committed first, and the test failed.

### Resolution: superseded by the fix on `master`

While this PR was open, `master` received commit `befd5a5`
("test(owner): fix Lost201Harness race with DraftAndAuthSync identity reset"),
which fixes the same race differently: after the identity switch it unmounts the
wizard and mounts a fresh one for the second lost-201 scenario. When `master`
was merged into this branch the two edits conflicted, and the conflict was
resolved in favour of `master`, so `OwnerRegister.test.jsx` on this branch is now
identical to `master` and this PR no longer changes it.

The change originally proposed here is kept below for reference.

### Originally proposed change (not merged)

- Seed a saved draft for the newly signed-in account with
  `saveOwnerRegisterDraft(validRegistrationData, 99)`, so the identity
  transition hydrates a complete wizard, as it would for a returning user.
- Apply both sign-in transitions inside `await act(...)`, so the reset has
  fully applied before the test continues.
- Assert that the Terms checkbox is unchecked after the transition (consent is
  never persisted in drafts), tick it again, and confirm the submit button is
  enabled before clicking, as a real user would.

### Verification of the original analysis

- **Reproduced the failure deterministically:** with the original test steps
  and the sign-in committed before the second click, the case failed 10 of 10
  runs with the exact CI message. Instrumenting the run showed `onboardOwner`
  called once and the "Please accept the Terms of Service" toast on screen.
- Fixed case: 10 of 10 consecutive runs pass, plus 5 of 5 with the onboarding
  rejection delayed by 40 ms (a temporary local edit, not committed).
- `vitest run src/pages/OwnerRegister`: 3 files, 82 tests pass; Prettier and
  ESLint are clean for the changed file.

## Notes for maintainers

When a test waits for loaded data, make the `waitFor` condition one that is
false under the component's initial state. Waiting on a value that the defaults
already satisfy passes immediately and leaves the rest of the test racing the
request.

When a test changes auth or other context state through a harness setter, wrap
the change in `act()` and assert on the post-transition UI before the next
interaction. Otherwise the test silently depends on whether its next event runs
before or after React commits the update.
