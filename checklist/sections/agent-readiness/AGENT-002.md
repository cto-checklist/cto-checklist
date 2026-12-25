---
id: AGENT-002
title: Agents can check their own work in minutes
question: "How does an agent find out it broke something: from a test, or from your customers?"
summary: Fast lint, typecheck and test commands exist, can target one file, exit non-zero on failure, and run without production access or a human pressing keys.
severity: recommended
stage: foundation
scope: project
applies_when: [coding-agents]
automation: auto
evidence: [repo, runtime, ci]
effort: m
group: Instructions and feedback
related: [AGENT-001, TEST-006, GIT-010, GIT-011, TEST-001]
origin: added
---

## Why it matters

An agent is only as good as the feedback it gets. With a 20-second test command it writes code, sees the failure and fixes it before you look. Without one it says "done" based on how the code reads, and the reviewer becomes the test suite.

Slow or flaky checks are nearly as bad. If the only option is a 25-minute suite that fails at random, the agent learns to ignore red results. TEST-006 asks whether written test instructions exist for agents. This item asks whether the checks are fast, honest and usable in a loop.

## What good looks like

- One documented command each for lint, typecheck (where the language has one) and tests.
- A single test file can be run on its own, usually in under 30 seconds.
- The full local check finishes in about 10 minutes or less.
- Every command exits non-zero on failure and never waits in watch mode or at a prompt.
- Tests run against local or sandbox services only.
- Results are the same twice in a row on unchanged code.
- For UI work, the agent has a way to open the app and see the result.

## How to verify

1. Find the commands in the instructions file, `package.json`, `Makefile` or the CI config.

2. Run each one from a clean checkout with no terminal attached. Record time and exit code.

   ```bash
   time CI=true pnpm lint </dev/null; echo "exit $?"
   time CI=true pnpm typecheck </dev/null; echo "exit $?"
   time CI=true pnpm test </dev/null; echo "exit $?"
   ```

   Swap in the project's own commands, for example `ruff check .`, `mypy .` and `pytest`, or `go vet ./...` and `go test ./...`.

3. Run one test file alone and time it.

   ```bash
   time pnpm vitest run "$TEST_FILE"     # Vitest
   time pytest "$TEST_FILE"              # Python
   time go test "./$PACKAGE_DIR"         # Go
   ```

4. Prove the checks catch a mistake. In a throwaway clone, break the logic in a function that matters. Run the tests. Then add a type error and run the typecheck. Both must fail with output that points at the problem.

   ```bash
   git diff --stat      # shows only your deliberate break
   git checkout -- .    # run in the throwaway clone only
   ```

5. Run the full suite twice on unchanged code. A different result means flaky tests.

6. Compare the local commands with CI. A check that exists only in CI is one the agent cannot run before it pushes.

   ```bash
   grep -nE "run:" .github/workflows/*.y*ml
   ```

## Evidence to capture

- Each command, its duration and its exit code.
- The result of the deliberate break: which check caught it and what it printed.
- Any test that changed result between two runs.
- Checks that run in CI and have no local equivalent.

## Verdict

- **Pass**: Lint, typecheck and tests run unattended, one file can be tested in under 30 seconds, the full check takes about 10 minutes or less, and the deliberate breaks were caught.
- **Partial**: The checks work and are honest, but one is missing, undocumented, slow, or cannot target a single file.
- **Fail**: There is no working test command, a check reports success on broken code, or the checks need production access or a person at the keyboard.

## How to fix

Add one script that runs everything, and document the single-file version next to it.

```json
{
  "scripts": {
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "check": "pnpm lint && pnpm typecheck && pnpm test"
  }
}
```

If the suite is slow, split unit tests from the tests that need a database, and let agents run the unit tests in the loop. Quarantine flaky tests the day you find them. Make CI call the same `check` script so the two cannot drift apart.

## Exceptions

- Large end-to-end suites can stay in CI, as long as a faster local check covers the same code.
- A language without a type checker does not need that command. Mark that part not applicable.

## Ask the human

- "Which checks do people run before they push, and which do they skip because they are slow?"
- "Are any failing tests known and ignored today? An agent cannot tell those from real failures."
