---
id: TEST-001
title: Tests run in CI and coverage cannot drop
question: "What's your actual coverage number right now?"
summary: The test suite passes on a clean clone, reports coverage for the whole codebase, and CI blocks a pull request that takes coverage below a set threshold. The target is as close to 100% as possible.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, runtime, ci, github]
effort: m
group: Coverage
related: [TEST-003, TEST-005, GIT-005, GIT-011, FLOW-001]
origin: rodric
source: voice-note-05
---

## Why it matters

Without tests, every change is a guess, and people respond by changing less. The code nobody dares to touch gets worse. Coding agents make this sharper, because they can change a lot quickly and need something that tells them when they broke it.

Coverage slips one pull request at a time. Nobody decides to go from 85% to 60%. It happens because nothing stopped it.

Coverage does not prove that the tests are good. It does prove which lines no test has ever run.

## What good looks like

- One documented command runs the whole suite, and it passes on a clean clone.
- Coverage counts every source file, including those no test imports.
- A threshold is set in the config, at or just below today's number.
- CI runs the suite with coverage on every pull request, and that check is required.
- The threshold goes up over time. Aim as close to 100% as you can.
- Few tests are skipped, and each skip has a reason.

## How to verify

1. Find the setup.

   ```bash
   ls jest.config.* vitest.config.* vite.config.* pytest.ini pyproject.toml .coveragerc phpunit.xml* .rspec go.mod 2>/dev/null
   grep -nE '"(test|test:[a-z]+|coverage)":' package.json
   grep -rnE "coverageThreshold|thresholds|fail_under|cov-fail-under|minimum_coverage" \
     jest.config.* vitest.config.* vite.config.* package.json pyproject.toml .coveragerc setup.cfg spec 2>/dev/null
   ```

2. Run the suite with coverage. Use the project's own command if it has one.

   ```bash
   npx vitest run --coverage                   # Vitest
   npx jest --coverage                         # Jest
   pytest --cov=. --cov-report=term-missing    # Python, with pytest-cov
   go test ./... -coverprofile=cover.out && go tool cover -func=cover.out | tail -1
   vendor/bin/phpunit --coverage-text          # PHP, needs Xdebug or PCOV
   ```

3. Check that the number is honest. Look at which files are excluded, and whether files without tests are counted. A 95% that covers only the tested files means little.

4. Count the skipped tests.

   ```bash
   git grep -nE "\b(it|test|describe)\.(skip|todo|only)\(|\bxit\(|\bxdescribe\(|@pytest.mark.skip|t\.Skip\(|markTestSkipped" | wc -l
   ```

5. Prove that the gate works. Raise the threshold above the current number in your local copy, then run the CI command. It must exit with an error.

   ```bash
   echo "exit code: $?"   # straight after the run
   ```

   Undo the change afterwards.

6. Check that CI runs it and that it is required.

   ```bash
   grep -rnE "coverage|--cov|test" .github/workflows .gitlab-ci.yml .circleci 2>/dev/null
   gh api "repos/$OWNER/$REPO/rules/branches/$DEFAULT_BRANCH" --jq '.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context'
   ```

## Evidence to capture

- The test command, the number of tests, and how many passed, failed and were skipped.
- Line and branch coverage, and what is excluded.
- The threshold and where it is set.
- The exit code when coverage is below the threshold.
- The CI job, and whether it is required.

## Verdict

- **Pass**: The suite passes, coverage counts all source files, a threshold within a few points of the current number is enforced, and the CI check is required.
- **Partial**: Tests run and pass in CI, but there is no threshold, it is far below the current number, or the check is not required.
- **Fail**: There are no tests, the suite does not pass on a clean clone, or CI does not run it.

## How to fix

1. Get the suite green. Delete or fix broken tests.
2. Turn on coverage for all source files and set the threshold to today's number, even if it is 23%.

   ```ts
   // vitest.config.ts
   export default defineConfig({
     test: {
       coverage: {
         include: ["src/**"],
         thresholds: { lines: 62, branches: 55, autoUpdate: true },
       },
     },
   });
   ```

   With `autoUpdate`, Vitest raises the numbers in the config when coverage improves. Commit that change.
3. Make the check required on the default branch.
4. Raise coverage where it counts first: money, permissions, then the riskiest functions from TEST-005.

## Exceptions

- Generated code, type declarations and config files can be excluded. List them in the config.
- A throwaway prototype with no users can wait.

## Ask the human

- "Coverage is `[number]`%. Is there a target, and who watches it?"
- "These folders are excluded from coverage: `[list]`. Why?"
