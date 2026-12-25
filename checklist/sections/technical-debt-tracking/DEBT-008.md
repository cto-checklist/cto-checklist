---
id: DEBT-008
title: TODO and FIXME comments are counted, linked and cleaned up
question: "How many TODOs are older than your newest engineer?"
summary: The number of TODO, FIXME and HACK comments is known and steady or falling. The ones that matter link to an issue, and old ones get fixed or deleted.
severity: optional
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [repo, ci]
effort: s
group: Metrics
related: [DEBT-001, ARCH-002, GIT-015]
origin: expanded
---

## Why it matters

`// TODO: check permissions here` was written on a Friday four years ago. The author has left. It is a security hole with a label on it, and the only people who will read the label are future attackers and embarrassed colleagues.

Most TODOs are harmless noise. That is the problem. Three hundred of them hide the five that describe a real bug.

## What good looks like

- One command gives you the count, and you know roughly what it was a year ago.
- A TODO that matters has an issue link, for example `TODO(#412): retry on timeout`.
- No TODO describes missing security, missing validation or lost data without an open issue.
- Few are older than two years.
- A lint rule or a CI step keeps new ones linked.

## How to verify

1. Count them. `git grep` only reads tracked files, so installed packages are skipped.

   ```bash
   git grep -IwE "TODO|FIXME|HACK|XXX" -- ':!*.lock' ':!*.min.js' ':!vendor/' | wc -l
   git grep -IwE "TODO|FIXME|HACK|XXX" -- ':!vendor/' | grep -cE "#[0-9]+|[A-Z]+-[0-9]+|https?://"
   ```

   The second number is how many carry a link. It is approximate.

2. Count them a year ago.

   ```bash
   git grep -IwE "TODO|FIXME|HACK|XXX" "$(git rev-list -1 --before='12 months ago' HEAD)" -- ':!vendor/' | wc -l
   ```

3. Find the oldest ones. This can take a few minutes on a large repo.

   ```bash
   git grep -nIwE "TODO|FIXME|HACK|XXX" -- ':!vendor/' ':!*.md' | while IFS=: read -r file line text; do
     when=$(git blame -L "$line,$line" --date=short -- "$file" | grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}' | head -1)
     echo "$when $file:$line $text"
   done | sort | head -20
   ```

4. Read all of them for serious content.

   ```bash
   git grep -nIwE "TODO|FIXME|HACK|XXX" -- ':!vendor/' \
     | grep -iE "auth|permission|secur|valid|sanitiz|escape|encrypt|password|race|lock|refund|charge|delete|temporary"
   ```

   Open each hit and decide whether it is a live risk.

5. Look for a rule that controls new ones.

   ```bash
   grep -rnE "no-warning-comments|expiring-todo-comments|godox|TD00[0-9]|flake8-todos" \
     .eslintrc* eslint.config.* .golangci.y*ml pyproject.toml ruff.toml .github/workflows 2>/dev/null
   ```

## Evidence to capture

- The count today, the count a year ago, and the number with a link.
- The five oldest, with dates.
- Any that describe a security, money or data risk, with file and line.
- The rule that controls new ones, or "none".

## Verdict

- **Pass**: The count is steady or falling, none of them hides a serious risk, and TODOs that matter link to an issue.
- **Partial**: No serious risk was found, but the count is rising or most have no link.
- **Fail**: A TODO describes a live security, money or data problem with no issue, or there are hundreds of old ones that nobody looks at.

## How to fix

1. Open issues for the serious ones today.
2. Sort the rest in one sitting. An agent can read each one and suggest: fix now, open an issue, or delete. Most old ones should be deleted.
3. Agree on a format, `TODO(#issue): text`, and enforce it. In JavaScript, `unicorn/expiring-todo-comments` can also fail a build when a date passes. Ruff's `TD` rules cover Python.
4. Check only changed lines in CI, so old comments do not block people.

The best moment to handle a TODO is in the pull request that adds it. The reviewer asks: "Fix it now or open an issue?"

## Exceptions

- Generated or vendored code does not count.
- A small project that uses TODOs as its only task list is fine while one person works on it.

## Ask the human

- "This comment at `[file:line]` says `[text]`. Is it still true?"
