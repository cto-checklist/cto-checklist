---
id: DEBT-005
title: You can see whether debt is shrinking or growing
question: "Is your debt list shrinking or just growing?"
summary: Closed debt items stay on record with dates, so you can compare items opened and closed each quarter. The team looks at the trend and knows which way it points.
severity: optional
stage: growth
scope: [org, project]
applies_when: []
automation: auto
evidence: [github, saas]
effort: s
group: Management
related: [DEBT-001, DEBT-003, DEBT-004, DEBT-006, ANA-005]
origin: expanded
---

## Why it matters

The team spends 15% of its time on debt and still feels slower. Is the time too little, or spent on the wrong things? Without a record of what was opened and closed, nobody can say. After two quarters the budget for it gets cut.

A simple chart protects that time. It also tells you early when new debt arrives faster than you can pay it.

DEBT-004 checks that time is spent on debt. This item checks that you can see the effect.

## What good looks like

- Finished items are closed with a date. They are never deleted.
- Items closed because they no longer matter are marked differently from those that were fixed.
- You can get opened and closed counts per quarter in a minute.
- Someone presents the trend at the debt review.
- The team can point to one result, such as fewer bugs in a module or a faster build.

## How to verify

1. Get opened and closed counts by quarter.

   ```bash
   gh issue list --repo "$OWNER/$REPO" --label "$DEBT_LABEL" --state all --limit 1000 \
     --json createdAt,closedAt,stateReason \
     --jq 'def q: .[0:4] + "-Q" + (((.[5:7] | tonumber) + 2) / 3 | floor | tostring);
           ([.[] | {k: (.createdAt | q), t: "opened"}]
            + [.[] | select(.closedAt != null) | {k: (.closedAt | q), t: (if .stateReason == "NOT_PLANNED" then "dropped" else "fixed" end)}])
           | group_by(.k) | .[]
           | "\(.[0].k) opened=\([.[] | select(.t == "opened")] | length) fixed=\([.[] | select(.t == "fixed")] | length) dropped=\([.[] | select(.t == "dropped")] | length)"'
   ```

   In Linear or Jira, use a created and completed chart filtered by the debt label.

2. If debt is tracked in a file, use its history to see what was added and removed.

   ```bash
   git log --since="12 months ago" --format="%ad %s" --date=short --stat -- "$DEBT_FILE"
   ```

3. Check for items that disappeared without a record. In a file, look for deleted lines with no commit message that explains them.

4. Ask the CTO which way the trend points. Then compare the answer with the numbers.

5. Pick one item fixed in the last quarter. Ask what got better.

## Evidence to capture

- The table of opened, fixed and dropped items per quarter.
- Where the team looks at the trend, or "nowhere".
- The CTO's expectation against the numbers.
- One example of a result.

## Verdict

- **Pass**: Closed items keep their dates, the trend can be produced on demand, and the team knows its direction.
- **Partial**: The data exists but nobody has looked at it, or fixed and dropped items cannot be told apart.
- **Fail**: Finished items vanish, or there is no way to tell whether debt is growing.

## How to fix

If you use an issue tracker with a label, you already have the data. Save the query above as a script, or create a chart in the tracker. Show it for two minutes at each quarterly review.

If you use a document, add a "Done" section with dates instead of deleting lines.

Counts are a rough measure. One large item can matter more than ten small ones. Pair the count with one number from the code, such as complexity (DEBT-006), and one from daily work, such as build time.

A rising count is not always bad. It goes up when people start writing things down. Look at the direction over three or four quarters.

## Exceptions

- With fewer than about ten items in total, a trend means nothing yet. Check only that closed items are kept.

## Ask the human

- "Do you think the debt grew or shrank this year? What makes you think so?"
