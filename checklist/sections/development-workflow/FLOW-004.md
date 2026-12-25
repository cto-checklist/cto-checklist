---
id: FLOW-004
title: Commit messages follow project conventions
question: "Can you tell what changed last week from the git log?"
summary: The project has a written commit message format, recent commits follow it, and each message says clearly what changed.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, ci]
effort: s
group: Commits
related: [FLOW-001, FLOW-005, GIT-013, TEST-002, TEST-003, DEPLOY-004]
origin: rodric
source: voice-note-06
---

## Why it matters

Production broke after yesterday's release. You open the log and see "fix", "wip", "fix again" and "asdf". Now you read every diff to find the one that matters, while customers wait.

This project keeps its full history and does not squash (FLOW-005). So each commit message is permanent, and it is worth thirty seconds of care.

A steady format also lets tools do work for you. They can write the changelog, choose the version number, and find every bug fix that came without a test.

## What good looks like

- The format is written down, in the contributing guide or the agent context file.
- It is a format the team agreed on. Conventional Commits is a good default: `fix(auth): stop login loop on expired session`.
- At least 9 of 10 recent commits follow it.
- Messages say what changed. "Update code" does not.
- A tool checks the format, so reviewers do not have to.

## How to verify

1. Find the written rule.

   ```bash
   git grep -niE 'conventional commits|commit (message|format|convention)' -- '*.md'
   ```

2. Find the tool that checks it.

   ```bash
   ls commitlint.config.* .commitlintrc* .husky/commit-msg lefthook.y*ml .pre-commit-config.yaml 2>/dev/null
   grep -rniE 'commitlint|semantic-pull-request|commitizen' .github/workflows/ package.json 2>/dev/null
   ```

3. Read the last 50 commits, without merges.

   ```bash
   git log origin/main --no-merges -50 --format='%h %an | %s'
   ```

4. Measure. This pattern is for Conventional Commits. Change it to match the project's own format.

   ```bash
   git log origin/main --no-merges -50 --format='%s' \
     | grep -cE '^(feat|fix|chore|docs|refactor|test|style|ci|build|perf|revert)(\([^)]+\))?!?: .+'
   ```

5. Find the empty ones.

   ```bash
   git log origin/main --no-merges -200 --format='%h %s' \
     | grep -iE '^[0-9a-f]+ (fix(es|ed)?|updates?|wip|tmp|test|stuff|changes?|asdf|misc|cleanup|\.+)$'
   ```

6. If commitlint is installed, prove that it rejects a bad message.

   ```bash
   echo "asdf" | npx commitlint; echo "exit $?"     # expect a non-zero exit
   ```

7. Pick last week. Using only the log, write three sentences on what changed. If you cannot, the messages are not good enough, whatever their format.

## Evidence to capture

- Where the format is written, and the tool that checks it.
- The share of the last 50 commits that follow it.
- Two good examples and the worst ones.
- Whether you could describe last week from the log.

## Verdict

- **Pass**: The format is written down, at least 90 percent of recent commits follow it, and the log tells you what happened.
- **Partial**: Commits are clear but nothing is written down, or the format is written down and 60 to 90 percent follow it.
- **Fail**: There is no agreed format and the messages vary by person, or vague messages such as "fix" and "wip" are common.

## How to fix

Write three lines in the contributing guide and in the agent context file. Agents then follow the format every time.

```bash
pnpm add -D @commitlint/cli @commitlint/config-conventional husky
echo '{ "extends": ["@commitlint/config-conventional"] }' > .commitlintrc.json
pnpm exec husky init
echo 'pnpm exec commitlint --edit "$1"' > .husky/commit-msg
```

`husky init` also adds a sample `pre-commit` hook that runs the tests. Keep it or delete it. Hooks can be skipped, so run commitlint in CI on the pull request as well.

Do not rewrite old history to fix old messages. Start from today.

## Exceptions

- Any format is fine if the team agreed on it. A ticket number plus a clear sentence passes.
- Messages from bots and merge commits do not count.

## Ask the human

- "I found no written commit format. Is there one the team follows by habit?"

## References

- https://www.conventionalcommits.org
