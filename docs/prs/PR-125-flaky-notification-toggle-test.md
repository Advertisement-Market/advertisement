# PR #125 — Harden the flaky notification-toggle test

## Context

The frontend `test:coverage` CI job intermittently failed on one case in
`frontend/src/pages/OwnerDashboard/OwnerDashboard.profileApi.test.jsx`:

> ignores a superseded toggle response that resolves out of order

The failure (`expected false to be true`) appeared only on CI and cleared on a
re-run. It was a test-timing flake, not a product defect — the optimistic
notification-preference toggle in `OwnerDashboard` and its sequence guard
(`prefSeqRef`) behave correctly.

## Root cause

The test exercised two rapid toggles on different preference keys:

1. `fireEvent.click('Weekly digest')` → seq 1, `weeklyDigest` optimistically `true`
2. `fireEvent.click('Payment confirmations')` → seq 2, `paymentConfirmations` optimistically `true`

Both clicks were dispatched synchronously, then the test asserted the result.
`togglePref` builds its next state and PUT payload from the `prefsState` closure
captured at the render in effect when the click handler runs. Whether the second
click observed the first toggle's update depended on React flushing a re-render
between the two synchronous events. Under coverage instrumentation on the slower
CI runner, that flush could land late, so the second handler read stale state and
the deferred PUT payloads no longer matched what the later assertions assumed.

## Change (test only — no component code touched)

- Await the re-render after each click, so the second toggle reads the updated
  preference state. This mirrors how discrete user events actually arrive and
  removes the dependency on React's internal flush timing.
- Assert each deferred PUT payload explicitly before resolving it, pinning the
  request sequence so the seq-guard behaviour is checked against a known state.
- Resolve each deferred PUT inside `act()`, which flushes its continuation before
  the assertion. The stale-response case now deterministically confirms the seq
  guard drops the superseded response, instead of relying on `waitFor` polling to
  happen to catch (or miss) an erroneous state update.

## Verification

- `OwnerDashboard.profileApi.test.jsx`: 8/8 pass; ran the file 5 times
  consecutively with no failures.
- Passes under `vitest run --coverage`, the exact command the CI job runs.
- `prettier --check` and `eslint` clean on the modified file.

## Related

- Companion note for maintainers: the test is ours (authored in-repo), so it was
  hardened rather than left as a known flake.
