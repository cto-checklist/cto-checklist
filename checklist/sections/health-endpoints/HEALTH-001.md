---
id: HEALTH-001
title: Basic health endpoint exists
question: "How does your load balancer know the app is actually alive?"
summary: A public endpoint at a standard path returns 200 in a few milliseconds whenever the process is up, without touching the database or any other dependency.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime, http]
effort: s
group: Basic health
related: [HEALTH-002, RES-001]
origin: rodric
source: voice-note-03
---

## Why it matters

Load balancers, container platforms and uptime monitors all need one cheap question they can ask every few seconds: is this process alive? Without it they guess. They either keep sending traffic to a dead instance, or they poll a real page and get slow, noisy answers.

The endpoint must not check the database. If it does, a five-second database blip makes every instance report "dead" at once, the platform restarts all of them, and a small problem becomes a full outage.

## What good looks like

- A health endpoint exists at a standard path: `/health`, `/healthz`, `/ping` or `/up`.
- It returns HTTP 200 whenever the process is running.
- It needs no authentication, so infrastructure can call it.
- It answers in under 50 ms locally because it does no I/O.
- It does not check the database, cache or any outside service. That is the job of HEALTH-002.

## How to verify

1. Find the route in the code.

   ```bash
   grep -rnE "['\"\`]/?(health|healthz|ping|up|livez)['\"\`]" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.go" \
     --include="*.rb" --include="*.php" --include="*.java" --include="*.cs" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .

   # Framework conventions
   ls app/api/health* pages/api/health* src/routes/health* 2>/dev/null
   grep -rn "healthcheck\|HEALTHCHECK" Dockerfile* docker-compose*.yml k8s/ helm/ 2>/dev/null
   ```

2. Read the handler. Confirm it returns a constant response and does not open a database connection, call a cache, or make an HTTP request.

3. Run the app and time the endpoint without any credentials.

   ```bash
   for p in health healthz ping up; do
     curl -s -o /dev/null -w "/$p -> %{http_code} in %{time_total}s\n" "http://localhost:$PORT/$p"
   done
   ```

4. If you have a deployed URL, probe it the same way. A 401, 403 or a redirect to a login page means infrastructure cannot use it.

5. Prove it stays up when a dependency is down. Stop the database or cache locally, then call the endpoint again. It should still return 200.

   ```bash
   docker compose stop db && curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:$PORT/health"; docker compose start db
   ```

## Evidence to capture

- The path and the file that defines it, or "none found".
- Status code and response time from the local run and from any deployed URL.
- Whether it answered without credentials.
- The status code while a dependency was stopped.

## Verdict

- **Pass**: The endpoint exists at a standard path, returns 200 without auth in under 50 ms, and still returns 200 with a dependency stopped.
- **Partial**: It exists and works, but lives at a non-standard path that is not documented, or you could read the handler but could not run it to confirm timing.
- **Fail**: There is no health endpoint, it requires authentication, it returns an error on a healthy app, or it checks dependencies and so goes down with them.

## How to fix

Add a route that returns a constant. Register it before auth middleware so it is never behind a login.

```ts
// Express / Hono / Fastify all look about like this
app.get("/health", (c) => c.json({ status: "ok" }));
```

Then point the platform at it: the `healthCheckPath` in Railway or Render, the `livenessProbe` in Kubernetes, the target group health check in AWS, or `HEALTHCHECK` in the Dockerfile. If the current endpoint queries the database, move that query to the deep health endpoint (HEALTH-002) and leave this one empty.

## Exceptions

- A worker or cron process with no HTTP server does not need this. Give it a heartbeat instead (see the background jobs section).
- A static site on a CDN has no process to check. Mark the item not applicable.

## Ask the human

- "I found no health endpoint at `/health`, `/healthz`, `/ping` or `/up`. Is there one at another path?"
- "Which URL does your hosting platform or load balancer poll today?"
