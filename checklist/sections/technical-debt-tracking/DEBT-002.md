---
id: DEBT-002
title: Each debt item says what it costs and how big the fix is
question: "Pick a debt item. Does it say why it matters?"
summary: Every debt item has a specific description, the damage it causes, a rough effort and a priority. Someone who did not write it can decide whether to fix it.
severity: recommended
stage: growth
scope: [org, project]
applies_when: []
automation: auto
evidence: [github, saas, repo]
effort: s
group: Visibility
related: [DEBT-001, DEBT-003]
origin: expanded
---

## Why it matters

The list says "Refactor auth". Nobody remembers who wrote it or what was wrong. It cannot be ranked, so it stays at the bottom forever.

Compare: "Session checks are copied in 14 places. Two of them forgot the expiry check and caused the March incident. About 3 days to move into one middleware." You can take that to a founder and get the three days.

## What good looks like

Each item has four things:

- **Description**: the exact place and problem, with file or module names.
- **Impact**: what it costs, such as slower work, bugs, risk, money or a blocked feature.
- **Effort**: a rough size. Small, medium or large is enough.
- **Priority**: relative to the other debt items.

A template asks for these, so nobody has to remember them.

## How to verify

1. Take a sample of ten open items: the five newest and the five oldest.

   ```bash
   gh issue list --repo "$OWNER/$REPO" --label "$DEBT_LABEL" --state open --limit 500 \
     --json number,title,body,labels,createdAt \
     --jq 'sort_by(.createdAt) | (.[0:5] + .[-5:]) | unique_by(.number)
           | .[] | "#\(.number) \(.title)\nlabels: \([.labels[].name] | join(", "))\n\(.body)\n-----"'
   ```

2. Score each one from 0 to 4, one point per field. Judge the meaning. "Impact: high" with no reason does not count.

3. Look for a template.

   ```bash
   git ls-files .github/ISSUE_TEMPLATE | grep -iE "debt|refactor|maintenance"
   ```

4. Count items that are only a title.

   ```bash
   gh issue list --repo "$OWNER/$REPO" --label "$DEBT_LABEL" --state open --limit 500 --json body \
     --jq '[.[] | select((.body // "") | length < 40)] | length'
   ```

5. Pick one item at random. Using only its text, say what you would change and what gets better. If you cannot, the item is not usable.

## Evidence to capture

- The sample with its scores and the average.
- The number of title-only items out of the total.
- The field most often missing. It is usually impact.
- The template path, or "none".

## Verdict

- **Pass**: At least 8 of the 10 sampled items have all four fields with real content.
- **Partial**: Most items have a useful description, but impact, effort or priority is often missing.
- **Fail**: Most items are only titles, or nothing shows why any of them matters.

## How to fix

Add a template. For GitHub, save this as `.github/ISSUE_TEMPLATE/tech-debt.md`:

```markdown
---
name: Technical debt
about: Something in the code that slows us down or puts us at risk
labels: tech-debt
---

**What and where** (files, module, service)

**What it costs us** (hours lost, bugs caused, feature blocked, risk)

**Size** S (under a day) / M (a few days) / L (a week or more)

**Priority** now / next / later, and why
```

Then repair the existing list. An agent can read the code behind each vague item and draft the four fields. The person who knows the area checks the impact. Close any item for which nobody can name a cost.

## Exceptions

- Size and priority can live in tracker fields instead of the text.
- A tiny item, such as deleting an unused file, does not need all four. Just do it.

## Ask the human

- "Item #N says only its title. Do you know what it means and why it matters?"
