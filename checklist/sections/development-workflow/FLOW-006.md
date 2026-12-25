---
id: FLOW-006
title: Branch flow documented
question: "Does your team agree on what promotes to staging?"
summary: One short document says how a change moves from feature branch to dev, staging and production, and the branches and CI triggers match it.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, ci, github, human]
effort: s
group: Merging
related: [GIT-006, FLOW-003, FLOW-007, ENV-001, ENV-002, ENV-003, DEPLOY-001, DEV-005]
origin: rodric
source: voice-note-06
---

## Why it matters

Ask three engineers how a change gets to production, and you may get three answers. One thinks staging deploys by itself. One thinks someone has to press a button. The third merges to main on a Friday, because nobody said that main is live.

New people and coding agents have it worse. They cannot guess, and a wrong guess here is a surprise release.

## What good looks like

- One page describes the flow: feature branch, dev environment, staging, production.
- It says who can do each step, and what must be true first.
- It says what deploys by itself and what needs a person.
- It says which branch to start from.
- The branches, CI triggers and environments match the page.

The standard flow is:

1. Start a feature branch from `staging`.
2. Deploy it to dev and test it there.
3. Open a pull request, get it reviewed, and merge it to `staging` with a regular merge.
4. Test staging as a whole. It should be stable and as close to production as possible.
5. Move `staging` to `main`, which deploys to production.

## How to verify

1. Find the page.

   ```bash
   git grep -liE 'branch(ing)? (strategy|flow|model)|feature branch|staging' -- '*.md' '.github/*'
   ```

2. Read it and write the flow down in five lines. Note every step you had to guess.

3. Compare with the real branches and the default branch.

   ```bash
   gh api "repos/$OWNER/$REPO" --jq '.default_branch'
   git branch -r | grep -E 'origin/(main|master|staging|dev|develop|production)$'
   ```

4. Compare with what CI does on each branch.

   ```bash
   grep -nE -A8 '^on:|^"on":' .github/workflows/*.y*ml
   grep -nE 'environment:|branches:|if:.*ref' .github/workflows/*.y*ml
   gh api "repos/$OWNER/$REPO/environments" --jq '.environments[].name'
   ```

   Check the branch settings on the hosting platform as well.

5. Follow one recent change through every step, using dates from the pull request and the deployments. Did it take the written path?

6. Ask two people, separately, how a change gets to production.

## Evidence to capture

- Where the page is, and when it last changed.
- The written flow next to the real one, with each difference.
- The change you followed, with a date for each step.
- Whether the two people gave the same answer.

## Verdict

- **Pass**: The flow is written down, the branches and CI match it, and the change you followed took that path.
- **Partial**: The flow is written down, but one step is missing or out of date. Also partial when everyone gives the same answer and nothing is written.
- **Fail**: Nothing is written and people disagree, or the page describes a flow that nobody uses.

## How to fix

Write it in `CONTRIBUTING.md` and link to it from the README and the agent context file. One table is enough.

```markdown
| Step | Branch | Environment | Who | Needs |
|---|---|---|---|---|
| Build | feature/* from staging | dev, on request | author | nothing |
| Merge | feature/* to staging | staging, automatic | author | 1 approval, green CI, tested on dev |
| Release | staging to main | production, automatic | lead | staging checked |
| Emergency | hotfix/* from main | production | on-call | see "Hotfix" below |
```

If the page and reality differ, decide which one is right, then change the other. Update the page in the same pull request as any change to the pipeline.

## Exceptions

- A team that merges straight to main with a preview per pull request has a shorter flow. It still needs the page.
- One page for the whole company is fine when every repo follows it. Link to it from each repo.

## Ask the human

- "How does a change get from your laptop to production? Walk me through the last one."
- "Who decides when staging goes to production?"
