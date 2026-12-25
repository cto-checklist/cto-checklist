---
id: TEST-002
title: Every bug fix comes with a test that would have caught it
question: "How many bugs have you fixed twice?"
summary: At least 80% of recent bug fixes include a test change in the same commit or pull request, and sampled tests really do fail when the fix is taken out.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github, runtime]
effort: s
group: Test habits
related: [TEST-001, TEST-003, FLOW-002, FLOW-004, IR-006]
origin: rodric
source: voice-note-09
---

## Why it matters

A bug is proof that your tests have a hole, and it tells you exactly where. If you fix the code and leave the hole, the bug can come back with the next refactor. The customer who reported it gets to report it again.

The best moment to write that test is while you are looking at the bug. You already know how to trigger it.

## What good looks like

- Every commit or pull request that fixes a bug adds or changes a test.
- The test fails on the old code and passes on the new code.
- The rule is written where people and agents read it: the contributing guide, the pull request template or the agent instructions.
- Reviewers, human or AI, ask for the test when it is missing.

## How to verify

1. List the last 20 fixes and mark which ones touched a test.

   ```bash
   TESTS='(\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|exs)$|_spec\.rb$|Test\.(php|java|kt)$|(^|/)test_[^/]*\.py$|(^|/)(tests?|spec|__tests__|e2e|cypress)/)'
   git log --no-merges -n 20 -i -E --grep='(^|[^a-z])(fix|fixes|fixed|bugfix|hotfix)([^a-z]|$)' --format=%H |
   while read -r sha; do
     if git show --name-only --format= "$sha" | grep -qE "$TESTS"; then r=yes; else r=NO; fi
     echo "$r  $(git show -s --format='%h %ad %s' --date=short "$sha")"
   done
   ```

2. Remove the entries that are not bug fixes, such as typos, lint and dependency bumps. Take older commits until you have 20 real ones, or all there are.

3. For each NO, look at the whole pull request. The test may be in a neighboring commit. Where there are no pull requests, check the commit before and the one after.

   ```bash
   gh api "repos/$OWNER/$REPO/commits/$SHA/pulls" --jq '.[].number'
   gh pr view "$PR" --json files --jq '.files[].path'
   ```

4. Work out the percentage.

5. Prove that the tests are real. Pick three fixes that have one. Take out the fix, keep the test, and run it. It should fail.

   ```bash
   git worktree add --detach /tmp/audit-fix "$SHA"
   cd /tmp/audit-fix
   git checkout "$SHA~1" -- "$FIXED_SOURCE_FILE"
   # install dependencies, then run only the test file from the fix
   cd - && git worktree remove --force /tmp/audit-fix
   ```

   A test that still passes does not cover the bug.

## Evidence to capture

- The number of real fixes sampled, how many had a test, and the percentage.
- The fixes without a test, with commit hash and subject.
- The result of the three "take the fix out" runs.
- Where the rule is written, if it is.

## Verdict

- **Pass**: At least 80% of sampled fixes have a test, and the tests you checked fail without the fix.
- **Partial**: Between 50% and 80% have one, or the share is high but a sampled test passes without the fix.
- **Fail**: Fewer than half of the fixes have a test, or there are no tests in the project.

## How to fix

1. Write the rule in the contributing guide and in `CLAUDE.md` or `AGENTS.md`: "Reproduce the bug with a failing test first. Then fix it."
2. Add a line to the pull request template: "Bug fix? Link the test that failed before this change."
3. Have the AI reviewer flag any fix without a test change.
4. Go back over the last ten fixes without one. Write tests for those that hurt customers.

Do not make this a hard CI rule. Some fixes really have nothing to test, and people will add empty tests to get past it.

## Exceptions

- Copy, styling, config and infrastructure fixes may have no sensible test. Leave them out of the count.
- An emergency fix can ship first if the test follows within a day or two.
- With fewer than five real fixes in the history, report the raw numbers instead of a percentage.

## Ask the human

- "`[N]` of the last 20 bug fixes had a test. Is there a rule about this?"
- "Which bug has come back more than once?"
