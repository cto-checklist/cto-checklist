---
id: DEPLOY-005
title: New version passes its health check before it gets traffic
question: "If you shipped a build that crashes on startup, would customers see it?"
summary: The platform calls the new version's health check and sends it production traffic only after it passes. A version that fails never gets traffic, the old one keeps serving, and the deploy is marked as failed.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: assisted
evidence: [repo, ci, cloud, http]
effort: s
group: Safe cutover
related: [HEALTH-001, HEALTH-002, DEPLOY-002, DEPLOY-006, RR-003]
origin: rodric
source: capture-2026-05-03
---

## Why it matters

Someone adds a required environment variable and forgets to set it in production. The build passes. The new version starts, throws, and exits. If the platform has already moved traffic, every customer gets an error page until someone notices and rolls back. With a gate, the platform sees the failed check, keeps the old version running, and the deploy goes red. Customers never know.

Having a health endpoint does not give you this. The endpoint (HEALTH-001, HEALTH-002) is the question. This item checks that the deploy asks it, and waits for the answer.

## What good looks like

- The production service has a health check path set in the deploy configuration.
- Traffic moves only after the new version returns 200. "The container started" is not enough.
- The check proves the new version can do its job, including reaching its database with the production configuration.
- There is a time limit. When it runs out, the deploy fails.
- After a failure the old version is still serving, and the team is told (DEPLOY-002).

## How to verify

1. Find the gate in the configuration.

   ```bash
   git grep -nIiE "readinessProbe|startupProbe|healthcheck|health_check|http_service.checks|deploymentCircuitBreaker|minimumHealthyPercent" \
     -- ':!*lock*' ':!*.md'
   ```

   | Platform | Where the gate lives |
   |---|---|
   | Kubernetes | `readinessProbe` on the container, plus `kubectl rollout status` in the pipeline |
   | AWS ECS | target group health check, plus the deployment circuit breaker |
   | Railway | `healthcheckPath` |
   | Render | `healthCheckPath` |
   | Fly.io | checks under `http_service` in `fly.toml` |
   | Cloud Run | startup probe |

   Settings made in a dashboard do not appear in the repo. Read them there.

2. Read what the path does. Follow it to the handler. A path that serves a static page or a login redirect proves nothing.

3. Check that the pipeline waits. A workflow that runs `kubectl apply` and exits is green even when no new pod ever becomes ready.

   ```bash
   git grep -nIE "kubectl|rollout status|ecs wait|wait-for-service-stability|helm upgrade" -- .github .gitlab-ci.yml .circleci
   ```

4. Prove it on staging, with permission. Staging must use the same gate settings as production. Deploy a branch whose health endpoint returns 500, and poll staging while it rolls out.

   ```bash
   while true; do
     curl -s -o /dev/null -m 5 -w "%{http_code} " "$STAGING_URL/health"; date +%T; sleep 1
   done
   ```

   Every response should be 200, served by the old version. The deploy should end as failed and post a message. Remove the branch afterwards.

5. If you cannot run that test, look in the history for a deploy that failed its health check, and confirm the old version kept serving.

## Evidence to capture

- The setting that defines the gate, with file and line or a note of the dashboard page.
- The path it calls, and what that handler checks.
- The time limit, and what happens when it runs out.
- The staging result: status codes seen during the bad deploy, and its final state.

## Verdict

- **Pass**: Traffic waits for a real health check. A broken version was shown, in a staging test or a past deploy, to get no traffic and fail the deploy.
- **Partial**: The gate is configured correctly but was never proven, or it works while the check is too shallow to notice a broken database connection.
- **Fail**: Traffic moves with no health check, the old version is stopped before the new one is proven, or a failed check still reports a successful deploy.

## How to fix

Set the health check path on the service. On most platforms this is one line. For Railway:

```json
{ "deploy": { "healthcheckPath": "/health", "healthcheckTimeout": 120 } }
```

On Kubernetes, add a readiness probe and make the pipeline wait for it.

```bash
kubectl rollout status "deployment/$APP" --timeout=180s
```

That command exits with an error if the rollout does not finish. Add `kubectl rollout undo` as the failure step so the bad version is removed.

To catch a bad database URL, check critical dependencies once at startup and exit if they fail, or call the deep health endpoint from the pipeline before the switch. Do not use the deep check as a probe that keeps running after cutover. A short database blip would then pull every instance out at once.

## Exceptions

- Static sites and serverless platforms that switch versions atomically have no process to wait for. Run a smoke test against the preview URL before promoting it.
- Workers with no HTTP server need another signal, such as a first heartbeat, before the old worker stops.

## Ask the human

- "Which URL does the platform call before it moves traffic to a new version?"
- "May I deploy a deliberately broken build to staging to prove the gate works?"
