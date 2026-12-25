---
id: DEBT-004
title: Time for paying off debt is reserved and really used
question: "What percentage of last sprint went to debt? Really?"
summary: The team has an agreed share of time for technical debt, often 10 to 20%. Closed items and merged work from the last quarter show it was spent on debt.
severity: recommended
stage: growth
scope: [org, project]
applies_when: []
automation: assisted
evidence: [github, saas, repo, human]
effort: s
group: Management
related: [DEBT-003, DEBT-005]
origin: expanded
---

## Why it matters

"We will clean it up after the launch." Then there is another launch. If debt has to win against a feature every time, it always loses, because the feature has a customer asking for it.

The cost shows up later, as a team that ships half as much as a year ago with the same people. By then the only proposal left is a rewrite, and that is far more expensive.

## What good looks like

- There is an explicit agreement, such as 15% of each sprint, one day a week, or one sprint per quarter.
- The founders or product lead know about it and agreed to it.
- The work is planned as named items from the debt list.
- When a deadline pushes it out, the time is given back later.
- Debt items were closed in the last quarter.

## How to verify

1. Look for the agreement in the team's docs.

   ```bash
   grep -rniE "(debt|refactor|maintenance|cleanup).{0,60}([0-9]+ ?%|sprint|day|week)|([0-9]+ ?%).{0,60}(debt|refactor|maintenance)" \
     --include="*.md" --exclude-dir=node_modules . | head
   ```

2. Ask two people separately what the target is: one engineer and the person who sets priorities. Different answers mean there is no agreement.

3. Count what was closed in the last 90 days, as a share of all closed work.

   ```bash
   gh issue list --repo "$OWNER/$REPO" --state closed --limit 1000 --json closedAt,labels \
     | jq --arg label "$DEBT_LABEL" '
         [.[] | select((.closedAt | fromdateiso8601) > (now - 7776000))]
         | { closed: length, debt: ([.[] | select(any(.labels[]; .name == $label))] | length) }'
   ```

4. Look at merged PRs over the same period for refactoring and maintenance work. Teams often do it without a label.

5. Look at the last three sprints or planning cycles. For each one, compare the debt work planned with the debt work finished.

6. Ask what happened to the reserved time during the last urgent deadline.

## Evidence to capture

- The agreed share, where it is written, and both people's answers.
- Debt closed against total work closed in the last 90 days.
- Planned and finished debt work for three cycles.
- One example of what happened under deadline pressure.

## Verdict

- **Pass**: Both people gave the same target, and closed work from the last quarter comes reasonably close to it.
- **Partial**: Debt gets fixed regularly with no agreed share, or the share is agreed and was missed in the last quarter for a stated reason.
- **Fail**: There is no agreement, it always gets pushed out, or no debt item was closed in the last quarter.

## How to fix

1. Start with 10%. A small share you keep is better than 20% you drop in the second week.
2. Show the person who sets priorities one example in their terms: "this module added four days to each of the last three features".
3. Put named debt items in the sprint next to the features, with owners.
4. Attach debt to features when they touch the same code. "While adding coupons, we move pricing into one module."
5. When a deadline wins, write down the time owed and pay it back in the next cycle.
6. Hand small, well-described items to coding agents. Dead code, missing types and duplicate helpers are good candidates. A person still reviews.

## Exceptions

- A few weeks of features only is fine before a fixed date, if the end is on the calendar.
- A team that improves the code as part of every feature can pass without a separate share. Look for proof in the merged PRs.

## Ask the human

- "What share of time is meant for debt, and who agreed to it?"
- "What was the last debt item you finished, and when?"
