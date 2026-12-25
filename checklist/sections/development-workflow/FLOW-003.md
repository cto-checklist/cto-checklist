---
id: FLOW-003
title: PRs tested on dev environment before merge
question: "How often do merges break staging?"
summary: A feature branch can be deployed to a dev or preview environment, and someone tests the change there before the pull request merges.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [ci, github, http, human]
effort: m
group: Pull requests
related: [ENV-002, ENV-003, ENV-008, FLOW-001, FLOW-006, TEST-004]
origin: rodric
source: voice-note-06
---

## Why it matters

"It works on my machine" is true, and it does not help. The laptop has a warm cache, an old session and a variable nobody added to the server. The first honest test is on a deployed copy.

If that first test happens on staging, everyone pays for it. Staging breaks, four other finished features cannot ship, and the team spends the afternoon finding out which merge did it. Staging is where finished work is tested together. It is not the place to find out whether a feature works.

## What good looks like

- Any feature branch can be deployed to a dev or preview environment before it merges.
- The deploy is automatic, or takes one command or click.
- The pull request links to the running copy.
- Someone uses the feature there, and the pull request says what they checked.
- Several branches can be tested at once, or there is a simple way to book the shared environment.
- The environment is behind Zero Trust or an equivalent (ENV-008).

## How to verify

1. Look for the deploy step.

   ```bash
   grep -rnEi 'preview|environment:|deploy' .github/workflows/ 2>/dev/null
   ls vercel.json netlify.toml render.yaml fly.toml railway.* wrangler.* 2>/dev/null
   ```

   Hosting platforms can create previews with no file in the repo. Check the dashboard too.

2. For recent merged pull requests, check whether the final commit was deployed before the merge.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 15 --json number,headRefOid,mergedAt \
     --jq '.[] | "\(.number) \(.headRefOid) \(.mergedAt)"' | while read -r n sha merged; do
     dep=$(gh api "repos/$OWNER/$REPO/deployments?sha=$sha" --jq '[.[] | "\(.environment)@\(.created_at)"] | join(" ")')
     echo "#$n merged=$merged deployed=${dep:-none}"
   done
   ```

3. "None" does not prove it was not tested. Some platforms post a comment or a status and create no deployment record. Look at the comments and checks of a few pull requests.

4. Open one preview, on a pull request that is open now. Confirm that it loads and runs the branch's code.

5. Read the pull requests for signs of testing: a note, a screenshot, a recording.

6. Ask how often staging broke in the last month because of a feature that did not work on its own.

## Evidence to capture

- How branches get deployed, and to which URL pattern.
- Out of the sample: how many were deployed before the merge, and how many show signs of testing.
- Whether the preview you opened worked.
- Recent breaks on staging and their causes.

## Verdict

- **Pass**: Branches deploy to a dev or preview environment, most sampled pull requests were deployed there before merging, and there are signs that someone tested them.
- **Partial**: The environment works, but it is used only for some changes, or nothing shows that anyone tested.
- **Fail**: A branch cannot be deployed before it merges, or the first deployed test happens on staging or production.

## How to fix

If your host supports previews for each pull request, turn them on. For most web apps this takes an hour.

If not, set up one shared dev environment and a manual workflow that deploys any branch to it.

```yaml
# .github/workflows/deploy-dev.yml
on:
  workflow_dispatch:
concurrency: dev
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: dev
    steps:
      - uses: actions/checkout@v4
      - run: ./scripts/deploy.sh dev
```

Run it with `gh workflow run deploy-dev.yml --ref $BRANCH`. Give the environment seeded test data and sandbox keys. Never point it at the production database. Add "How I tested it" to the pull request template.

## Exceptions

- Libraries and command line tools have nothing to deploy. A test release or a CI run on each supported platform does this job.
- Changes to documents, comments or tests do not need a deploy.
- Mobile apps use test builds in place of a URL.

## Ask the human

- "I see no deployments for feature branches. How do you test a change before you merge it?"
- "When did a merge last break staging, and what caused it?"
