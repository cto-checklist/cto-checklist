---
id: PERF-002
title: App memory is tracked over time
question: "Is your app using more memory today than it did a week ago?"
summary: The memory used by each app process is graphed with at least a week of history, so a slow climb between restarts is easy to see.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, runtime, saas, cloud]
effort: s
group: Memory
related: [PERF-003, PERF-004, MON-001]
origin: rodric
source: voice-note-11
---

## Why it matters

A leak does not look like a problem on any single day. Memory rises by 30 MB an hour. The process hits its limit after three days, gets killed, and restarts clean. Customers see a few failed requests that nobody can reproduce.

Frequent deploys hide it completely, because every deploy restarts the app. Then comes a holiday week with no deploys, and the app falls over on its own. The graph makes the slope obvious.

## What good looks like

- Memory is graphed for each app process or container, including workers.
- The graph goes back at least seven days.
- The memory limit is known, and drawn on the same graph if possible.
- Restarts and deploys are visible, so you can tell a leak from a normal start.
- For Node, Java or Go you can see heap and total memory separately.

## How to verify

1. Find where memory is measured. The platform graph counts, if it shows each service and keeps enough history.

   ```bash
   git grep -nIE "memoryUsage\(|collectDefaultMetrics|process_resident_memory|runtime\.ReadMemStats|psutil|OTEL_" -- ':!*lock*'
   git grep -nIiE "mem_limit|memory:|max-old-space-size|-Xmx" -- '*.yml' '*.yaml' '*.toml' '*.json' 'Dockerfile*' ':!*lock*'
   ```

2. Open the graph for each app service and set it to seven days or more. Describe the shape:

   - **Flat, or a repeating wave**: healthy.
   - **A saw-tooth that drops only at restarts**: likely a leak.
   - **Steps that never come down**: something is being kept, such as a cache with no limit.

3. Match the drops with deploys. If memory falls only when you deploy, deploys are hiding a leak.

4. Check for processes killed for using too much memory.

   ```bash
   kubectl get pods -A -o json | jq -r '.items[] | . as $p | .status.containerStatuses[]?
     | select(.lastState.terminated.reason == "OOMKilled") | "\($p.metadata.namespace)/\($p.metadata.name)"'
   docker inspect --format '{{.Name}} OOMKilled={{.State.OOMKilled}}' $(docker ps -aq)
   ```

5. Run a quick test locally. Start the app in production mode, send steady traffic for a few minutes, and compare memory before and after.

   ```bash
   ps -o rss= -p "$APP_PID"
   npx autocannon -c 20 -d 120 "http://localhost:$PORT/$TEST_PATH"
   sleep 30; ps -o rss= -p "$APP_PID"
   ```

   Run it three times. The first rise is warm-up. If it keeps rising by the same amount each time, look closer.

## Evidence to capture

- The tool and how much history it keeps.
- The seven-day graph or its numbers for each service: lowest, highest, and the limit.
- The shape you saw, and whether drops match deploys.
- Any process killed for memory in the last 30 days.
- The local before and after numbers.

## Verdict

- **Pass**: Every app process and worker has a memory graph with at least seven days of history, and the limit is known.
- **Partial**: History is shorter than seven days, or the web app is covered and the workers are not.
- **Fail**: Memory is not recorded, or you can see only the current value.

A visible leak is a finding to report. It does not fail this item, because the graph did its job.

## How to fix

Use the platform's container memory graph first. It costs nothing, and it is enough to see a slope.

For more detail in Node, `prom-client` exports heap and total memory with one line:

```ts
import { collectDefaultMetrics } from "prom-client";
collectDefaultMetrics();
```

Client libraries for Python, Go and Java have the same defaults. Mark deploys on the graph, so everyone can see what a restart hides.

## Exceptions

- Serverless functions live for minutes, so there is no long trend. Track peak memory for each invocation against the limit.
- Databases are meant to fill memory with cache. Judge those under MON-001.

## Ask the human

- "Where can I see memory for the app over the last week?"
- "Does anyone restart the app now and then to make it behave?"
