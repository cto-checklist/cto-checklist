---
id: TEST-003
title: Every new feature ships with tests
question: "What shipped last sprint with zero tests?"
summary: At least 80% of recent feature commits or pull requests include tests, and those tests check what the feature is supposed to do.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github, runtime]
effort: s
group: Test habits
related: [TEST-001, TEST-002, TEST-004, FLOW-002, FLOW-004]
origin: rodric
source: voice-note-09
---

## Why it matters

"We will add tests later" means never. By the time later comes, the author has forgotten the edge cases and the next feature is already due.

New code is also the code that changes most. It gets adjusted every week for the first months, often by someone who did not write it. The tests are how that person finds out what must keep working.

## What good looks like

- Every pull request that adds a feature adds tests for it.
- The tests cover the main path, at least one failure, and who is allowed to use it.
- They check results, not only that the code ran.
- Small features have unit tests. Features on a business-critical path also have an end-to-end test (TEST-004).
- The rule is written down and reviewers apply it.

## How to verify

1. List the last 20 features and mark which ones touched a test.

   ```bash
   TESTS='(\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|exs)$|_spec\.rb$|Test\.(php|java|kt)$|(^|/)test_[^/]*\.py$|(^|/)(tests?|spec|__tests__|e2e|cypress)/)'
   git log --no-merges -n 20 -i -E --grep='^(feat|feature|add|implement|introduce)([^a-z]|$)' --format=%H |
   while read -r sha; do
     if git show --name-only --format= "$sha" | grep -qE "$TESTS"; then r=yes; else r=NO; fi
     echo "$r  $(git show -s --format='%h %ad %s' --date=short "$sha")"
   done
   ```

   If the commit messages follow no convention, use merged pull requests instead.

   ```bash
   gh pr list --state merged --limit 40 --json number,title,files \
     --jq '.[] | "\(.number)\t\(.title)\t\([.files[].path] | map(select(test("test|spec"; "i"))) | length) test files"'
   ```

2. Remove the entries that are not features, such as docs, config and refactors.

3. For each NO, check the rest of the pull request. If there is none, check the commits just before and after.

4. Work out the percentage.

5. Read the tests of three features. For each one, ask whether the test would fail if the feature stopped working. Then try it: break the main line of the feature locally and run its tests.

   ```bash
   npx vitest run "$TEST_FILE"    # or the project's equivalent
   git checkout -- "$SOURCE_FILE" # undo your change
   ```

## Evidence to capture

- The number of features sampled, how many had tests, and the percentage.
- The features without tests, with commit or pull request.
- The result of breaking three features on purpose.
- Where the rule is written, if it is.

## Verdict

- **Pass**: At least 80% of sampled features have tests, and the tests you tried fail when the feature is broken.
- **Partial**: Between 50% and 80% have tests, or most have them but a sampled test did not notice the broken feature.
- **Fail**: Fewer than half of the features have tests, or there are no tests in the project.

## How to fix

1. Make tests part of "done" in the contributing guide and in the agent instructions.
2. Turn on coverage for changed lines. Codecov, `diff-cover` and similar tools report how much of a pull request is tested. Start at 80% for new lines. This helps old codebases most, because it ignores the past.
3. Ask the AI reviewer to list any behavior in the pull request that has no test.
4. Pick the last three features without tests that customers use daily, and cover those first.

## Exceptions

- An experiment behind a feature flag, seen by a small group, can ship without full tests. It needs them before it opens to everyone.
- Pure layout work can use a visual check or a component story.
- With fewer than five features in the history, report the raw numbers instead of a percentage.

## Ask the human

- "These recent features have no tests: `[list]`. Was that a decision?"
- "What happens in review when a pull request has no tests?"
