---
id: DEPLOY-002
title: The team is notified of every deploy, success or failure
question: "How would you find out about a silent deploy failure?"
summary: Every production deploy posts a message to a channel the whole team reads, whether it succeeded or failed, and the history of deploys and failures can be looked up later.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, ci, github, saas, human]
effort: s
group: Pipeline stability
related: [DEPLOY-001, DEPLOY-004, ERR-005, MON-006]
origin: rodric
source: voice-note-07
---

## Why it matters

An engineer merges a security fix on Friday and goes home. The deploy fails at the last step. Nobody is told, so everybody believes the fix is live. The old version keeps running all weekend.

Success messages matter as much as failure messages. When errors jump at 15:10, the first question is "what changed?" A channel that says "v142 went live at 15:07" answers it in seconds. And if you only announce failures, silence can mean "all good" or "the notifier is broken".

## What good looks like

- A successful production deploy posts to a shared channel automatically.
- A failed one posts too, and it stands out.
- The message names the version or commit, who triggered it, the environment, and a link to the run.
- The message goes to the whole team, not only to the person who pushed.
- You can list past deploys and see how many failed.

## How to verify

1. Look for a notification step in the pipeline.

   ```bash
   git grep -nIiE "slack|discord|teams|telegram|webhook|notify|mail" -- .github/workflows .gitlab-ci.yml .circleci
   ```

   Also check the hosting platform's own integrations and the GitHub app for Slack. These send messages with nothing in the repo.

2. Read the condition on each step. In GitHub Actions a step with no condition is skipped when an earlier step fails, so it announces only successes. Look for `if: always()`, or a pair of `success()` and `failure()`. For a separate notify job, the same rule applies to its `needs`.

3. Check that every way the deploy can fail reaches the notifier. A step inside the deploy job will not run if the build job before it failed.

4. Prove delivery. Find the latest successful run and the latest failed one.

   ```bash
   gh run list -R "$OWNER/$REPO" --workflow "$DEPLOY_WORKFLOW" --status success --limit 1 --json url,createdAt
   gh run list -R "$OWNER/$REPO" --workflow "$DEPLOY_WORKFLOW" --status failure --limit 1 --json url,createdAt
   ```

   Then find both messages in the channel, or ask someone to. A configured webhook that posts to an archived channel does not count.

5. Check that the history is recorded somewhere you can query.

   ```bash
   gh api "repos/$OWNER/$REPO/deployments?environment=production&per_page=10" \
     --jq '.[] | [.created_at, .sha[0:7], .creator.login] | @tsv'
   ```

## Evidence to capture

- The step or integration that sends the message, with file and line.
- The channel name and who is in it.
- The condition that makes it fire on failure.
- One real success message and one real failure message, with dates.
- Where past deploys can be listed.

## Verdict

- **Pass**: Successes and failures both reach a channel the team reads, you saw a real message of each kind, and past deploys can be listed.
- **Partial**: Only failures are announced, or both are configured but you could not confirm that messages arrive.
- **Fail**: Nothing is sent, failures are not announced, or messages go to a dead channel or a single person.

## How to fix

Add one job at the end of the workflow that always runs and reports the result.

```yaml
notify:
  needs: [build, deploy]
  if: always()
  runs-on: ubuntu-latest
  steps:
    - env:
        WEBHOOK: ${{ secrets.DEPLOY_WEBHOOK_URL }}
        RESULT: ${{ needs.deploy.result }}
        RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
      run: |
        jq -n --arg t "Production deploy: $RESULT. ${GITHUB_SHA::7} by $GITHUB_ACTOR. $RUN_URL" '{text: $t}' \
          | curl -sf -X POST -H 'Content-Type: application/json' -d @- "$WEBHOOK"
```

`needs.deploy.result` reads `skipped` when the build failed first. Treat anything other than `success` as a failure. Then break a staging deploy on purpose and check that the message arrives.

## Exceptions

- A team that deploys dozens of times a day may send successes to a separate, quieter channel. Failures still go where people look.
- A solo developer can use the platform's email. Both outcomes should still be recorded.

## Ask the human

- "Which channel do deploy messages go to, and is everyone in it?"
- "Can you show me the message from the last failed deploy?"
