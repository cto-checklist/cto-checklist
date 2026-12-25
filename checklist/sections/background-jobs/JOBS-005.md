---
id: JOBS-005
title: Queue depth and the age of the oldest job raise alerts
question: "Your workers died an hour ago. Who found out first, you or a customer?"
summary: Each queue reports how many jobs are waiting and how long the oldest has waited. An alert fires when that wait passes what users can tolerate.
severity: critical
stage: foundation
scope: project
applies_when: [background-jobs]
automation: assisted
evidence: [repo, runtime, cloud, saas]
effort: s
group: Monitoring
related: [JOBS-003, JOBS-004, HEALTH-002, MON-001, LST-005]
origin: added
---

## Why it matters

The website can be up, every health check green, and nothing is being processed. The worker crashed on boot after a deploy, or one slow job type is holding every slot. Password reset emails stop. Orders stay "processing". The app returns 200 to everything.

Age tells you more than depth. Ten thousand waiting jobs may clear in a minute. Three waiting jobs, the oldest from 40 minutes ago, mean the queue is stuck.

## What good looks like

- Depth and age of the oldest waiting job are recorded for every queue.
- Each queue has a maximum acceptable wait, based on what the job does. A password reset has a much shorter one than a weekly report.
- An alert fires when the wait passes that limit, and it reaches a person.
- An alert also fires when a queue has work and no running workers.
- Urgent jobs do not share a queue with slow bulk work.

## How to verify

1. List the queues and worker processes from code, process files and deployment config. Note which worker serves which queue and with what concurrency.

2. Read the current state from the queue. Use the line that fits.

   ```bash
   # BullMQ on Redis, with the default key prefix
   redis-cli -u "$REDIS_URL" LLEN "bull:$QUEUE:wait"
   # RabbitMQ
   rabbitmqctl list_queues name messages_ready messages_unacknowledged consumers
   # SQS
   aws sqs get-queue-attributes --queue-url "$QUEUE_URL" --attribute-names ApproximateNumberOfMessages
   ```

   SQS publishes the age as the CloudWatch metric `ApproximateAgeOfOldestMessage`. Sidekiq exposes it as `Sidekiq::Queue.new("default").latency`. For a queue in a database table, select the oldest pending row that is due.

3. Open the monitoring tool. Find the chart and alert rule for each queue. Record the threshold and where the alert goes.

4. Run it. Locally or in staging, stop the worker and enqueue a few jobs. The age should climb.

   ```bash
   docker compose stop worker
   # enqueue a few jobs through the app, wait, then read the metric
   docker compose start worker
   ```

   In staging, leave the worker stopped until the alert arrives. Get permission first.

## Evidence to capture

- Each queue with its current depth, oldest age, alert threshold and alert destination.
- The metric before and after the worker was stopped.
- Time from stopping the worker to the alert, if tested.

## Verdict

- **Pass**: Every important queue reports its oldest wait, an alert with a sensible limit reaches a person, and stopping a worker was shown to raise it.
- **Partial**: Only depth is alerted on, some important queues are missing, or the alert exists and was never tested.
- **Fail**: Workers can stop without anyone being told, or nobody can say how far behind the queues are.

## How to fix

Use what your platform publishes first. SQS already has the age metric, so you only need an alarm on it. For a Redis or database queue, export two numbers every minute from a process that is not the worker.

```ts
// BullMQ: age of the oldest job at the front of the waiting list
const [oldest] = await queue.getJobs(["waiting"], 0, 0, true);
const ageSeconds = oldest ? (Date.now() - oldest.timestamp) / 1000 : 0;
metrics.gauge("queue.oldest_age_seconds", ageSeconds, { queue: queue.name });
metrics.gauge("queue.waiting", await queue.getWaitingCount(), { queue: queue.name });
```

BullMQ keeps jobs that have a priority in a separate `prioritized` set, so measure that too if you use it. The `timestamp` is when the job was created. For delayed or retried jobs, measure from when they became due, or a normal delay will look like a stuck queue.

Another way works with any queue. Enqueue a tiny job every minute that sends a heartbeat (JOBS-004). If the queue is stuck, the heartbeat stops.

Then split slow bulk work into its own queue, so an export cannot delay a password reset.

## Exceptions

- A batch queue that is meant to fill up and drain overnight needs a limit that matches, such as "empty by 07:00".
- Managed platforms that push events straight to a function may not have a queue to read. Alert on their delivery delay or backlog metric.

## Ask the human

- "How long can each of these queues be behind before a customer notices?"
- "Has a worker ever been down without anyone knowing? How did you find out?"

## References

- [Amazon SQS CloudWatch metrics](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html)
- [Sidekiq: monitoring](https://github.com/sidekiq/sidekiq/wiki/Monitoring)
