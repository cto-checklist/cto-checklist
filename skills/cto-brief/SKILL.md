---
name: cto-brief
description: Brief a CTO on the state of their audits. Use when the user asks "what's the state of our audits", "what changed since the last audit", "what should engineering fix this quarter", "summarise the audit for the board", or wants a status across several projects.
---

# CTO briefing

The user wants the short version: where things stand, what moved, and what to do about it. Read the audit workspace and answer like a chief of staff, in under a minute of reading.

## Gather

From the audit workspace:

```bash
cto-checklist project list
cto-checklist score org --json                 # may not exist yet
cto-checklist score <project> --json           # for each project
cto-checklist diff <project> --json            # when it has two or more audits
ls waivers/
```

Read the result files behind anything you are going to mention: `audits/<target>/<date>/<ID>.md`. A briefing that repeats a title without the evidence is useless.

## Say

Lead with the answer. Then, in this order, leaving out any part that has nothing in it:

1. **One line per target:** grade, score and the direction since the last audit.
2. **Critical failures:** what is wrong, in plain words, with the one piece of evidence that proves it. Group the same failure across projects.
3. **What got worse** since the previous audit. Regressions matter more than long-standing gaps.
4. **What got better.** Short. Name who or what fixed it if the results say.
5. **Three things to do next:** the fixes that buy the most for the least work. Say roughly how much work each is.
6. **Waiting on a person:** blocked items and what would unblock them, and waivers whose review date has passed.
7. **How old the data is.** If the latest audit is more than a month old, say so and offer to re-run it.

## Style

- Plain sentences. No scorecard dumps, no tables unless there are four or more projects.
- Item ids in brackets after the plain-language point, for example "production has no off-site backup (HA-004)".
- Absolute dates.
- If the user asks for a board or investor version, drop the ids, keep the grades, and frame each failure as a business risk with its fix and rough cost.
- Do not soften a critical failure, and do not invent urgency for a recommended one.
