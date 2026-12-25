---
id: PERF-001
title: Response time is graphed for every endpoint
question: "Which endpoint is your slowest right now?"
summary: Server response times are recorded for each endpoint and graphed over time, using percentiles as well as averages, and somebody uses the list of slowest endpoints to decide what to optimize.
severity: recommended
stage: foundation
scope: project
applies_when: [http-api]
automation: assisted
evidence: [repo, runtime, saas, human]
effort: m
group: Response time
related: [MON-001, MON-002, MON-003, FEP-002, LST-002]
origin: rodric
source: voice-note-11
---

## Why it matters

Endpoints get slower a little at a time. The orders page took 200 ms at launch. It takes four seconds now, because it loads every order the customer ever made. Nobody shipped a slow page. The data grew.

One average for the whole app hides this. Thousands of fast calls to a tiny endpoint pull the number down, and the page that makes you money is the one that suffers.

## What good looks like

- Response time is recorded for every request, grouped by route pattern such as `/orders/:id`, not by full URL.
- You can see p50 and p95 for each endpoint over at least two weeks.
- You can sort endpoints by slowest, and by total time spent.
- Somebody looks at that list regularly and picks what to fix.
- Anything averaging over 500 ms is either being worked on or accepted for a known reason.

## How to verify

1. Find what measures response time.

   ```bash
   git grep -nIiE "tracesSampleRate|opentelemetry|dd-trace|newrelic|prom-client|prometheus_client|http_request_duration|elastic-apm" -- ':!*lock*'
   ```

   Request logs with a duration field (MON-003) also work, if the log tool can group by path and draw percentiles.

2. If the app exposes metrics, run it, send some traffic, and read them.

   ```bash
   for i in $(seq 1 20); do curl -s -o /dev/null "http://localhost:$PORT/$TEST_PATH"; done
   curl -s "http://localhost:$PORT/metrics" | grep -iE "duration|latency" | head -20
   ```

   Check that the route label is a pattern. If each order ID makes its own series, the graph is useless and the bill is high. Also check that `/metrics` is not open to the internet in production.

3. Open the production tool and list the ten slowest endpoints by p95, and the ten that use the most total time. If you cannot make this list, the item fails.

4. Take the slowest one and look at the last two weeks. Is it getting worse?

5. Ask what the last optimization was and how it was chosen.

## Evidence to capture

- The tool, and its sample rate if it samples.
- The slowest endpoints with p50, p95 and request count.
- Any endpoint averaging over 500 ms.
- The date and result of the last optimization made from this data.

## Verdict

- **Pass**: Production response times are graphed by endpoint with percentiles, you produced the slowest list, and someone acts on it.
- **Partial**: The data is there but nobody uses it, only averages are available, or some services are not covered.
- **Fail**: Response time is not recorded, there is only one number for the whole app, or the tool is configured but receives nothing.

Slow endpoints do not fail this item. Not knowing about them does. List anything over 500 ms as a recommendation.

## How to fix

The quickest route is the error tracker you already have. With Sentry, performance data needs one setting:

```ts
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0.1, // 10% of requests. Raise it while traffic is low.
});
```

An equivalent is OpenTelemetry sending to Grafana, Datadog or another backend. Traces are worth having because they show why a request is slow, for example 40 queries where one would do.

Then take the top three endpoints by total time, fix one, and compare the graph before and after.

## Exceptions

- Endpoints that stream, long-poll or hold a WebSocket open are slow on purpose. Leave them out of the list.
- Calls to a language model or a large export may take many seconds. Give them their own target.

## Ask the human

- "Where do you look to see which endpoint is slowest?"
- "What did you last make faster, and how did you pick it?"
