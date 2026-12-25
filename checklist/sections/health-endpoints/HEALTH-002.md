---
id: HEALTH-002
title: Deep health endpoint checks every dependency
question: "The database is down. Are you getting a 200 OK, or the truth?"
summary: A token-protected endpoint checks the database, cache, queues and outside services one by one, names the one that is failing, and returns 503 when any of them is down.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: assisted
evidence: [repo, runtime, http]
effort: m
group: Deep health
related: [HEALTH-001, RES-001, DB-001, MON-001]
origin: rodric
source: voice-note-03
---

## Why it matters

"The app is up" and "the app can do its job" are different facts. An app can answer requests while its database connection is broken, its cache is full, or the payment provider is rejecting its key. The deep health endpoint is the one place that tells you which of those is true, in seconds, without reading logs.

It is protected because the answer is a map of your infrastructure. An open endpoint that lists your services and their error messages is a gift to an attacker.

## What good looks like

- A second endpoint exists, separate from basic health, for example `/health/deep` or `/readyz`.
- It requires a token, API key or header. Without one it returns 401 or 403.
- It checks every outside service the app needs: database, cache, queue, object storage, key third-party APIs.
- The response lists each service with its own status, not one overall flag.
- It returns HTTP 503 when any dependency is unhealthy, and says which one and why.
- Each check has a short timeout, so a hung dependency cannot hang the endpoint.
- Basic health (HEALTH-001) keeps returning 200 while this one reports a failure.

## How to verify

1. Find the endpoint and list what it checks.

   ```bash
   grep -rnE "health/(deep|ready|detailed|full)|readyz|readiness" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   ```

   Read the handler. Write down each dependency it touches.

2. List what the app actually depends on, from its config and environment variables.

   ```bash
   grep -hoE "^[A-Z0-9_]*(DATABASE|DB|REDIS|QUEUE|AMQP|KAFKA|S3|BUCKET|SMTP|API)[A-Z0-9_]*" .env.example 2>/dev/null | sort -u
   cat docker-compose*.yml 2>/dev/null | grep -E "^\s+image:"
   ```

   Compare the two lists. Any dependency in the second list and not in the first is a gap.

3. Call it without credentials. It must refuse.

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:$PORT/health/deep"
   ```

4. Call it with the token and read the body.

   ```bash
   curl -s -w "\nHTTP %{http_code}\n" -H "Authorization: Bearer $HEALTH_TOKEN" "http://localhost:$PORT/health/deep"
   ```

5. Break something on purpose. Stop one dependency and call both endpoints.

   ```bash
   docker compose stop redis
   curl -s -w "\nHTTP %{http_code} in %{time_total}s\n" -H "Authorization: Bearer $HEALTH_TOKEN" "http://localhost:$PORT/health/deep"
   curl -s -o /dev/null -w "basic: %{http_code}\n" "http://localhost:$PORT/health"
   docker compose start redis
   ```

   Deep health should return 503 within a few seconds and name Redis. Basic health should still return 200.

## Evidence to capture

- The path and the header or token it expects (never the token value).
- The list of services it checks, next to the list of services the app depends on.
- Status code without credentials.
- A sample healthy response.
- The response and timing with one dependency stopped.

## Verdict

- **Pass**: Protected, covers every real dependency, reports each one separately, returns 503 with the failing service named, and does not hang.
- **Partial**: It exists and is protected, but misses one or more real dependencies, or reports only an overall status.
- **Fail**: There is no deep health endpoint, it is open to the public, it returns 200 while a dependency is down, or it hangs or crashes when a dependency is unavailable.

## How to fix

Run every check in parallel with its own timeout and report them individually.

```ts
const checks = {
  database: () => db.execute("select 1"),
  redis: () => redis.ping(),
  payments: () => fetch("https://api.stripe.com/healthcheck"),
};

app.get("/health/deep", requireToken(process.env.HEALTH_TOKEN), async (c) => {
  const results = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      const started = Date.now();
      try {
        await Promise.race([check(), timeout(2000)]);
        return [name, { status: "healthy", ms: Date.now() - started }];
      } catch (err) {
        return [name, { status: "unhealthy", error: String(err).slice(0, 200) }];
      }
    }),
  );
  const body = Object.fromEntries(results);
  const healthy = results.every(([, r]) => r.status === "healthy");
  return c.json({ status: healthy ? "healthy" : "unhealthy", checks: body }, healthy ? 200 : 503);
});
```

Store the token in your secret manager, compare it in constant time, and give it to your monitoring tool so a failing dependency pages someone.

## Exceptions

- If the endpoint is reachable only on a private network or behind Zero Trust, the network is the protection and a token is optional. Record how you confirmed it is not reachable from the internet.
- A dependency the app can fully work without (for example an analytics sink) may be reported as "degraded" without turning the whole response into a 503.

## Ask the human

- "Deep health at `[path]` answers without credentials. It shows service names and error text. Is it only reachable on a private network?"
- "Which outside services would stop the app from doing its job if they were down? I want to compare that with what the endpoint checks."
