---
id: DEPLOY-001
title: Clear, stable deployment workflow
question: "How many of your last 50 production deploys failed, and how long did each one stay broken?"
summary: An automated, documented workflow ships every change to production. It is passing now, fewer than 10% of recent runs failed, and a broken pipeline gets fixed the same day.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, ci, github, human]
effort: m
group: Pipeline stability
related: [DEPLOY-002, DEPLOY-005, FLOW-006, ENV-001, ENV-002, RR-003]
origin: rodric
source: voice-note-07
---

## Why it matters

The deploy pipeline is also your repair tool. When production breaks, the fix travels through it. If it fails one time in four, you find that out in the middle of an outage, with a one-line fix that cannot get out.

A flaky pipeline changes how people work. They batch changes to avoid it, so each deploy gets bigger and riskier. Then someone starts deploying from their laptop, and nobody knows what is running.

## What good looks like

- One automated workflow ships to production. Nobody runs deploy commands from a laptop.
- The trigger for each environment is obvious, for example `staging` branch to staging and `main` to production.
- The steps are written down in the README or the agent context file, including how to deploy by hand if CI is down.
- The latest production deploy succeeded.
- Fewer than 10% of the last 50 deploy runs failed.
- When the pipeline breaks, fixing it comes before feature work.

## How to verify

1. Find the deployment workflow, whatever the CI system.

   ```bash
   ls .github/workflows/ .gitlab-ci.yml .circleci/config.yml bitbucket-pipelines.yml Jenkinsfile 2>/dev/null
   git grep -nIiE "deploy|release|production" -- .github/workflows .gitlab-ci.yml .circleci
   ls railway.json railway.toml render.yaml fly.toml vercel.json wrangler.toml wrangler.jsonc Procfile 2>/dev/null
   ```

   Some platforms deploy straight from a Git push with no workflow file. That counts as automated. Take the history from the platform instead.

2. Read the triggers. Write down which branch or tag ships to which environment.

3. Compare that with the docs.

   ```bash
   git grep -nIiE "deploy" -- '*.md'
   ```

4. Measure the failure rate. Set `$DEPLOY_WORKFLOW` to the workflow file name.

   ```bash
   gh run list -R "$OWNER/$REPO" --workflow "$DEPLOY_WORKFLOW" --limit 50 \
     --json conclusion --jq 'group_by(.conclusion) | map({conclusion: .[0].conclusion, count: length})'
   ```

   Leave cancelled and skipped runs out of the total.

5. Measure how long it stayed broken. List the runs in order and find the gap between each failure and the next success on the same branch.

   ```bash
   gh run list -R "$OWNER/$REPO" --workflow "$DEPLOY_WORKFLOW" --limit 50 \
     --json createdAt,conclusion,headBranch,url \
     --jq '.[] | [.createdAt, .conclusion, .headBranch, .url] | @tsv'
   ```

6. Compare the commit on production with the last successful run. If they differ, someone is deploying another way.

## Evidence to capture

- The workflow file or platform setting that deploys production.
- The trigger for each environment, and where it is documented.
- Counts of success and failure over the last 50 runs, and the failure rate.
- The longest time the pipeline stayed broken.
- Date and link of the last successful production deploy.

## Verdict

- **Pass**: Production deploys are automated and documented, the latest one succeeded, and under 10% of recent runs failed.
- **Partial**: The workflow is automated and currently works, but it is undocumented, the failure rate is between 10% and 20%, or there is too little history to measure.
- **Fail**: Production is deployed by hand, the pipeline is broken right now, or more than 20% of recent runs failed.

## How to fix

If you deploy by hand, put the exact commands you type today into a workflow that runs on push to the production branch. Do not redesign anything yet.

If the pipeline is flaky, open the last ten failures and sort them by cause. It is usually one or two things: a flaky test, a network download with no cache, or a missing secret. Fix the most common one first.

Then write ten lines in the README: what triggers each environment, where to watch a deploy, and what to do when it fails.

## Exceptions

- Mobile apps that go through store review cannot deploy on every merge. Judge the pipeline that builds and submits the release.
- A manual approval button before production is fine. The steps after the click must still be automated.

## Ask the human

- "I found no deployment workflow. How does code get to production, and where can I see the history?"
- "When the pipeline last broke, who fixed it and how long did it take?"
- "Can anyone deploy from their own machine? Has anyone done it this quarter?"
