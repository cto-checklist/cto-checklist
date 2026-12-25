---
id: DEBT-001
title: Technical debt is written down in one list
question: "Name your top three debt items right now."
summary: Known technical debt lives in one place the whole team can find, such as a label, board or document. It has real items, and someone added or closed one in the last quarter.
severity: recommended
severity_note: Treat as critical when known debt touches payments, security or data integrity and is not written down anywhere.
stage: foundation
scope: [org, project]
applies_when: []
automation: assisted
evidence: [repo, github, saas, human]
effort: s
group: Visibility
related: [DEBT-002, DEBT-003, DEBT-008, ARCH-001]
origin: expanded
---

## Why it matters

Ask three engineers for the worst part of the codebase and you get three answers. Each one is right. None of it is written down, so it never competes with feature work. It comes up in an incident, when someone says "yes, we knew about that".

Planning suffers too. A feature estimated at a week takes a month, because it lands on a module everyone knew was fragile and nobody mentioned.

## What good looks like

- There is one list per project, or one for the company with a project field.
- Every engineer can say where it is.
- It has real items, including the ones people complain about.
- Adding an item takes under two minutes.
- It changed in the last quarter.
- The CTO can name the top three without opening it.

## How to verify

1. Look for labels in the issue tracker.

   ```bash
   gh label list --repo "$OWNER/$REPO" --limit 200 | grep -iE "debt|refactor|cleanup|maintenance"
   gh issue list --repo "$OWNER/$REPO" --label "$DEBT_LABEL" --state open --limit 500 \
     --json number,title,createdAt,updatedAt \
     --jq '.[] | [.number, .createdAt[0:10], .updatedAt[0:10], .title] | @tsv'
   ```

   In Linear or Jira, open the matching label, project or saved view.

2. Look for a document in the repo.

   ```bash
   git ls-files | grep -iE "debt|known[-_]?issues" | grep -iE "\.(md|csv)$"
   git log -1 --format="%ad" --date=short -- "$DEBT_FILE"
   ```

3. Find the date of the most recent added or closed item.

4. Ask two engineers separately: "What are the three worst pieces of debt here?" Check whether their answers are on the list. This is the most telling step.

5. Compare with the code. Take the five files that change most often, and the largest ones. Ask whether any is known to be painful, then look for it on the list.

   ```bash
   git log --since="12 months ago" --name-only --format= | sed '/^$/d' | sort | uniq -c | sort -rn | head -10
   ```

## Evidence to capture

- Where the list is, and how debt is marked.
- The number of open items and the date of the last change.
- The engineers' top three, and how many were on the list.
- Painful files that are missing from it.

## Verdict

- **Pass**: One findable list has real items, changed in the last quarter, and contains most of what the engineers named.
- **Partial**: The list exists but has not changed for three to six months, is spread over several places, or misses a named major item.
- **Fail**: There is no list, it is empty, it has not been touched for over six months, or the answer is "we just know".

## How to fix

1. Create one label, for example `tech-debt`, in the tracker you already use. Do not start a new tool for this.
2. Hold one 45-minute session. Everyone writes down what slows them down or scares them. Merge duplicates and create the issues.
3. Ask a coding agent to propose more, from the most changed files, complexity reports and old TODOs. Keep only what the team agrees with.
4. Add the rule to code review: a shortcut taken on purpose gets an issue with the label before the merge.

Ten honest items are better than two hundred that nobody reads.

## Exceptions

- A new project may have very little debt. An almost empty list passes if engineers agree that nothing is missing.
- Security vulnerabilities belong in their own process with deadlines. Link to them from here.

## Ask the human

- "Without looking, what are your top three debt items?"
- "Which part of the system do you avoid changing?"
