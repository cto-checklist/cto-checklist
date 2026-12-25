---
id: AUTH-004
title: Auth system has comprehensive tests
question: "What happens when someone sends an expired token? Is there a test for it?"
summary: Automated tests cover login, logout, expiry, tampered credentials and forbidden access, they run in CI, and they fail when the auth check is removed.
severity: critical
stage: foundation
scope: project
applies_when: [user-accounts]
automation: auto
evidence: [repo, runtime, ci]
effort: m
group: Auth system
related: [AUTH-001, AUTH-007, TEST-001, TEST-004]
origin: rodric
source: voice-note-02
---

## Why it matters

When auth breaks closed, users complain within minutes. When it breaks open, nobody complains. The app works perfectly for everyone, including people who should not be there.

Tests are the only thing that notices. A refactor that swaps two middleware lines can expose every route, and the happy-path login test stays green.

## What good looks like

- Tests cover login with right and wrong credentials.
- Tests send a missing, malformed, tampered and expired credential, and expect a 401 each time.
- Tests replay a credential after logout and expect a refusal.
- Tests call a privileged route as a normal user and expect a 403 or 404.
- The tests go through the real middleware. They do not mock the check they claim to test.
- They run in CI on every pull request and block the merge when they fail.

## How to verify

1. Find the tests.

   ```bash
   git ls-files | grep -Ei "(test|spec)" | xargs grep -liE "401|403|unauthorized|forbidden|expired|log ?in|session" 2>/dev/null
   ```

2. Run them with the project's own runner. For example:

   ```bash
   pnpm exec vitest run auth      # or: pnpm exec jest auth
   pytest -k auth
   go test ./... -run Auth
   ```

   Check the count. Zero tests matched is not a pass.

3. Look for skipped tests and for mocks of the check itself.

   ```bash
   git grep -nE "(it|test|describe)\.(skip|todo)|xit\(|xdescribe\(|pytest\.mark\.skip|t\.Skip\(" -- '*test*' '*spec*'
   git grep -nEi "mock.*(auth|session|getUser|current_?user)" -- '*test*' '*spec*'
   ```

4. Fill in this table from the tests you read: login success, login failure, no credential, malformed, tampered, expired, after logout, wrong role.

5. Prove the tests can fail. In a throwaway clone, make the auth check always succeed and run the suite. Several tests must go red. If none do, the tests protect nothing. Discard the clone.

6. Confirm the suite runs in CI and is a required check.

   ```bash
   gh api "repos/$OWNER/$REPO/rules/branches/$DEFAULT_BRANCH" \
     --jq '.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context'
   ```

   Classic branch protection is separate. Read it at `repos/$OWNER/$REPO/branches/$DEFAULT_BRANCH/protection`, which needs admin access.

## Evidence to capture

- Test files and the scenario table.
- The test run output, with passed, failed and skipped counts.
- How many tests failed once the auth check was disabled.
- The CI job that runs them, and whether it is required.

## Verdict

- **Pass**: All eight scenarios are covered, the tests pass, they run in CI, and disabling the check makes them fail.
- **Partial**: Login, missing credential and wrong role are covered, but another named scenario is missing, or the tests are not required in CI.
- **Fail**: There are no auth tests, they cover only the happy path, they are skipped or failing, or they still pass with the check disabled.

## How to fix

Write one table-driven test against a real protected route. It covers most of the list in a few lines.

```ts
const cases = [
  ["no credential", undefined],
  ["malformed", "Bearer nonsense"],
  ["tampered", `Bearer ${tamper(validToken)}`],
  ["expired", `Bearer ${expiredToken}`],
  ["after logout", `Bearer ${revokedToken}`],
] as const;

test.each(cases)("%s is refused", async (_name, header) => {
  const res = await app.request("/api/me", { headers: header ? { authorization: header } : {} });
  expect(res.status).toBe(401);
});
```

Then add the wrong-role test, and make the job a required check.

## Exceptions

- With a hosted login page, you do not need to test the provider's password form. You still test how your app treats each kind of bad session.

## Ask the human

- "The auth tests cover `[X]` and not `[Y]`. Are there tests in another repo, or is this a known gap?"
