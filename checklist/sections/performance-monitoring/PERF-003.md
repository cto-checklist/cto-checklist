---
id: PERF-003
title: Growing memory sends an alert before the app is killed
question: "Will you know about a memory leak before your users do?"
summary: An automatic alert fires when app memory stays near its limit or keeps climbing over hours, and it reaches somebody who can act before the process is killed.
severity: recommended
stage: growth
scope: project
applies_when: []
automation: assisted
evidence: [repo, saas, cloud, human]
effort: s
group: Memory
related: [PERF-002, PERF-004, MON-008, IR-005]
origin: rodric
source: voice-note-11
---

## Why it matters

If the first sign of a leak is the process being killed, you found out from the crash. Every request in progress was lost. If all instances started together, they also run out together, and the whole app goes down at once.

Leaks climb for hours or days. That is plenty of warning, if something is watching the slope.

## What good looks like

- An alert fires when memory stays above about 80% of the limit for several minutes.
- Ideally a second one fires on steady growth, long before the level is dangerous.
- A process killed for using too much memory always sends an alert too.
- The alert reaches a person or a watched channel, and names the service.
- The team knows the first step: capture a heap dump (PERF-004), then restart.

## How to verify

1. Look for the rules in code.

   ```bash
   git grep -nIiE "memory|heap|oom" -- '*.rules' '*alert*' '*.tf' 'monitoring/*' 'grafana/*' ':!*lock*'
   ```

2. List the alerts in the monitoring tool or cloud provider and pick out the ones on memory.

   ```bash
   aws cloudwatch describe-alarms \
     --query 'MetricAlarms[?contains(MetricName, `emory`)].[AlarmName,Threshold,Period,ActionsEnabled]' --output table
   gcloud monitoring policies list --project "$PROJECT_ID" --format="table(displayName,enabled)"
   ```

3. For each rule, write down the threshold and compare it with the real limit. An alert at 2 GB on a container limited to 1 GB can never fire.

4. Compare the rule with the last 30 days of the graph from PERF-002. Would it have fired? Did it?

5. Prove it on staging, with permission. Lower the threshold below the current memory level, wait for the message, then put it back.

6. Find out what happens on a crash. Ask for the last process killed for memory, and how the team heard about it.

## Evidence to capture

- Each memory rule with its threshold, duration and destination, next to the real limit.
- Services with no rule.
- The date of the last memory alert, or the result of the staging test.

## Verdict

- **Pass**: Every app process has an automatic alert on memory level or growth, set below its real limit, and delivery was confirmed.
- **Partial**: The alert exists but was never seen to arrive, or it covers the web app and not the workers.
- **Fail**: There is no memory alert, the threshold is above the limit, or the only sign is the process being killed.

## How to fix

Add a level alert first. In Prometheus on Kubernetes:

```yaml
- alert: MemoryNearLimit
  expr: |
    max by (namespace, pod, container) (container_memory_working_set_bytes{container!=""})
      / max by (namespace, pod, container) (kube_pod_container_resource_limits{resource="memory"}) > 0.8
  for: 10m
```

Then add one for growth. This fires when a process gains more than 10 MB an hour, averaged over six hours:

```yaml
- alert: MemoryKeepsGrowing
  expr: deriv(process_resident_memory_bytes[6h]) * 3600 > 10 * 1024 * 1024
  for: 2h
```

Pick the number from your own graph. Most hosted tools have the same thing under "forecast" or "anomaly" alerts.

A scheduled restart hides a leak and can buy you time. If you use one, write down that it is there and open a ticket for the real cause.

## Exceptions

- Serverless functions: alert on out-of-memory errors and on peak memory near the limit.
- Runtimes that reserve a fixed heap at startup, such as the JVM, look full from the outside. Alert on heap used after garbage collection.

## Ask the human

- "How did you find out the last time the app ran out of memory?"
- "Is there a scheduled restart anywhere? What is it for?"
