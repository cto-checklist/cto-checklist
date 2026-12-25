---
id: DEPLOY-006
title: Deploys drop no requests
question: "What happens to a customer who clicks Pay while you are deploying?"
summary: New instances take over before old ones stop, old instances finish the requests they already have, and a steady stream of requests during a deploy shows no errors.
severity: recommended
severity_note: Critical once you take payments or deploy during business hours at scale.
stage: growth
scope: project
applies_when: [http-api]
automation: assisted
evidence: [repo, runtime, http, cloud]
effort: m
group: Safe cutover
related: [DEPLOY-005, RES-001, RR-004, LST-007]
origin: added
---

## Why it matters

A platform that stops the old version and then starts the new one is down for the time in between. Even a rolling deploy drops work if the old process exits the moment it is told to stop. The customer's card is charged, the connection closes, and they see an error. They press Pay again.

It also pushes deploys into the evening, when fewer people are around to fix a bad one. If deploys are invisible, you can ship at 11am with the whole team awake.

DEPLOY-005 stops a broken version from getting traffic. This item is about what happens to requests when the new version is fine.

## What good looks like

- The new version is running and healthy before the old one is told to stop (rolling or blue-green).
- On SIGTERM the app stops accepting new connections, finishes the current requests, closes its database pool, and exits.
- The platform waits longer than your slowest normal request before it kills the process.
- Database migrations work with both the old and new code, because both run at once.
- A request loop during a deploy shows zero failures.

## How to verify

1. Check the rollout strategy. In Kubernetes, look at `strategy`, `maxUnavailable` and `replicas`. In ECS, look at `minimumHealthyPercent`. Elsewhere, look for a rolling, blue-green or overlap setting. A single instance with a `Recreate` strategy always has a gap.

2. Look for a shutdown handler.

   ```bash
   git grep -nIE "SIGTERM|enableShutdownHooks|server\.close|closeWithGrace|signal\.Notify|graceful" -- ':!*lock*' ':!*.md'
   ```

   Web servers such as Gunicorn, Puma and PHP-FPM handle this themselves. Check their timeout settings.

3. Check that the signal reaches the app. `CMD npm start` or a shell-form `CMD` in a Dockerfile can leave a shell or npm as the main process, and the app may never hear SIGTERM.

4. Prove draining locally. Start the app the way production does, send a request that takes a few seconds, and stop the process while it is running.

   ```bash
   curl -s -o /dev/null -w "slow request: %{http_code}\n" "http://localhost:$PORT/$SLOW_PATH" &
   sleep 1 && kill -TERM "$APP_PID"
   wait
   ```

   The request should finish with its normal status. `000` means the connection was cut.

5. Prove the whole thing on staging. Run a request loop, start a normal deploy, and count the results.

   ```bash
   for i in $(seq 1 600); do
     curl -s -o /dev/null -m 10 -w "%{http_code}\n" "$STAGING_URL/$READ_PATH"; sleep 0.5
   done | sort | uniq -c
   ```

   Extend the loop if the deploy takes longer than five minutes.

## Evidence to capture

- The rollout strategy and the number of instances.
- The shutdown handler, with file and line, and the platform's kill timeout.
- The result of the local SIGTERM test.
- Status code counts from the staging loop, with the deploy's start and end times.

## Verdict

- **Pass**: The loop during a real deploy shows no failed requests, and a request in progress survives SIGTERM.
- **Partial**: The strategy and shutdown handler look right but no deploy was measured, or a handful of requests fail during the switch.
- **Fail**: The old version stops before the new one is ready, or requests in progress are cut off.

## How to fix

Set the platform to start new instances first, then handle SIGTERM.

```ts
process.on("SIGTERM", () => {
  server.close(async () => {
    await db.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 25_000).unref();
});
```

Keep that limit a little under the platform's own kill timeout, which is 30 seconds by default in Kubernetes. Kubernetes also keeps sending traffic for a moment after SIGTERM, so add a short `preStop` sleep of about 5 seconds.

For migrations, split breaking changes in two. Add the new column in one deploy. Remove the old one in a later deploy, once nothing reads it.

## Exceptions

- An internal tool or an early product with an agreed maintenance window can accept a short gap. Write down the window.
- An app that must run as a single instance, for example because it writes to a local disk, cannot overlap. Record why, and how long the gap lasts.

## Ask the human

- "Do you avoid deploying at certain times of day? Why?"
- "May I run a request loop against staging while you deploy?"
