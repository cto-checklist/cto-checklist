---
id: FLOW-007
title: Emergency fixes have a documented path
question: "Production is down at 2am. Which rules can you skip, and who checks afterwards?"
summary: A written hotfix path says who may skip which steps, keeps the tests running, and makes sure the fix is reviewed afterwards and merged back to staging.
severity: recommended
stage: growth
scope: [org, project]
applies_when: []
automation: assisted
evidence: [repo, github, human]
effort: s
group: Merging
related: [FLOW-006, GIT-005, GIT-007, RR-001, IR-005]
origin: added
---

## Why it matters

The normal path takes a day. During an outage nobody waits a day. If there is no agreed short path, someone invents one at 2am. They push straight to main, skip the tests, and break a second thing.

The other half comes a week later. The fix went to main and never to staging. The next release replaces main with staging's version, and the outage comes back.

## What good looks like

- One short page describes the path, next to the normal flow.
- It starts with one question: can you roll back? That is usually faster and safer than a fix.
- It names who may approve or bypass, and more than one person can do it.
- Hotfix branches start from `main`, so they carry no unfinished work.
- Tests still run. What gets shorter is the waiting.
- A second person looks at the change, during the incident or the next working day.
- The fix goes back into `staging` straight away.

## How to verify

1. Find the page.

   ```bash
   git grep -niE 'hot-?fix|emergency|break.?glass' -- '*.md'
   ```

2. Find past hotfixes.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --base main --limit 100 --json number,title,headRefName,mergedAt \
     --jq '.[] | select(.headRefName + " " + .title | test("hot-?fix|urgent|emergency"; "i")) | "\(.mergedAt[0:10]) #\(.number) \(.title)"'
   ```

3. Check that nothing is on main and missing from staging.

   ```bash
   git fetch origin
   git log --no-merges --oneline origin/staging..origin/main
   ```

   Each line is a commit that the next release could undo. Check by hand whether the same change reached staging in another commit.

4. Look for recent uses of a bypass. This works with rulesets and needs admin access. It covers the last month.

   ```bash
   gh api "repos/$OWNER/$REPO/rulesets/rule-suites?time_period=month&per_page=100" \
     --jq '.[] | select(.result=="bypass") | "\(.pushed_at) \(.actor_name) \(.ref)"'
   ```

5. Take the last two hotfixes. Did tests run? Did someone review them, before or after? Did they reach staging, and when?

6. Ask two people who might be on call what they would do. They should give the same answer without looking it up.

## Evidence to capture

- Where the page is, and who may approve or bypass.
- The last two hotfixes: tests, review, and merge back to staging.
- Commits on main that are missing from staging.
- Uses of the bypass and the reason for each.

## Verdict

- **Pass**: The path is written down, more than one person can carry it out, and the last hotfixes ran tests, were reviewed, and reached staging.
- **Partial**: The path is written down but untested, or a recent hotfix missed one step, such as the later review.
- **Fail**: There is no agreed path, only one person can ship an emergency fix, or a fix on main never reached staging.

## How to fix

Add this to the page from FLOW-006 and change the names.

```markdown
## Hotfix

1. Can you roll back? Do that first.
2. Branch from main: `hotfix/<what>`. Fix only the problem.
3. Open a pull request to main. CI must pass.
4. Approval: anyone on the on-call list. If nobody answers in 15 minutes,
   merge with the bypass and say so in the incident channel.
5. After the deploy, open a pull request from main to staging the same day.
6. If you used the bypass, get a review the next working day.
```

Practise it once with a harmless change. You will find the missing permission on a quiet afternoon and not during an outage.

## Exceptions

- If the normal path takes under 30 minutes from commit to production, you may not need a second one. Write that down, and say who can approve at night.

## Ask the human

- "Tell me about the last emergency fix. Which steps did you skip?"
- "If the lead is asleep, who can ship a fix to production?"
