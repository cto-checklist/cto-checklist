---
id: DEBT-003
title: The debt list is reviewed every quarter and stale items are closed
question: "When was your last debt review, and what changed?"
summary: The team reviews technical debt at least quarterly. They re-rank it, choose what to fix next and close what no longer matters. No item sits for over a year without a decision.
severity: recommended
stage: growth
scope: [org, project]
applies_when: []
automation: assisted
evidence: [github, saas, repo, human]
effort: s
group: Management
related: [DEBT-001, DEBT-002, DEBT-004]
origin: expanded
---

## Why it matters

The list was made with good intentions eighteen months ago. It now holds 140 items. Half of them describe code that has since been rewritten. People stopped opening it, so the three items that matter are buried under the rest.

Priorities also shift. A slow report was harmless with ten customers. With a thousand it takes the database down each Monday. Someone has to look again.

## What good looks like

- A recurring review is in the calendar, at least every quarter, with an owner.
- The last one took place on schedule.
- It re-ranks the top items, picks some for the next cycle, and closes the rest that no longer apply.
- Every item older than 12 months has a recorded decision: do it, keep it with a reason, or close it.
- Someone from product or the business hears the outcome.

## How to verify

1. Look for the review in the docs, then ask to see the calendar entry.

   ```bash
   grep -rniE "debt review|quarterly review|backlog (review|grooming|refinement)" \
     --include="*.md" --exclude-dir=node_modules . | head
   ```

2. Find items open for more than a year, and those with no activity for a year.

   ```bash
   gh issue list --repo "$OWNER/$REPO" --label "$DEBT_LABEL" --state open --limit 500 \
     --json number,title,createdAt,updatedAt \
     --jq '(now - 31536000) as $cut
           | { total: length,
               over_a_year: ([.[] | select((.createdAt | fromdateiso8601) < $cut)] | length),
               silent_for_a_year: ([.[] | select((.updatedAt | fromdateiso8601) < $cut)] | length) }'
   ```

3. Look for signs of a real review: several items closed, commented on or re-ranked around the same date.

   ```bash
   gh issue list --repo "$OWNER/$REPO" --label "$DEBT_LABEL" --state closed --limit 500 \
     --json closedAt,stateReason \
     --jq 'group_by(.closedAt[0:7]) | .[] | "\(.[0].closedAt[0:7]) closed=\(length) not_planned=\([.[] | select(.stateReason == "NOT_PLANNED")] | length)"'
   ```

4. Take the three oldest open items. Check the code they describe. Does the problem still exist?

5. Ask what changed because of the last review. Look for one item that was picked and then finished.

## Evidence to capture

- The planned cadence and the date of the last review.
- Counts: total open, older than a year, silent for a year.
- Whether the three oldest items are still valid.
- One decision from the last review and its result.

## Verdict

- **Pass**: The last review was within the past quarter, it changed the list, and every item older than 12 months has a decision.
- **Partial**: Reviews happen but irregularly, or they happen and some old items still have no decision.
- **Fail**: There is no review, the last one was over six months ago, or old items are ignored and the list only grows.

## How to fix

Book one hour per quarter. Use this agenda:

1. Ten minutes: close what is fixed, gone or no longer matters. Be generous.
2. Twenty minutes: add what hurt this quarter. Use incidents and slow projects as prompts.
3. Twenty minutes: rank the top ten by cost against effort.
4. Ten minutes: put three of them in the next cycle, each with a name.

Before the meeting, have an agent check every item against the current code and mark those that look obsolete. That removes most of the boring part.

Closing an item is a valid result. If it matters, it will come back.

## Exceptions

- A team that ranks debt in every sprint planning does not need a separate meeting. Check that old items get a decision there.
- A deliberate long-term item is fine with a written reason and a date to look again.

## Ask the human

- "Who runs the review, and when is the next one?"
- "What is the oldest item on the list, and why is it still open?"
