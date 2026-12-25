---
id: JOBS-003
title: Jobs that give up are kept, alerted on and reviewed
question: "How many jobs have permanently failed this month, and who looked at them?"
summary: A job that runs out of retries lands in a dead-letter queue or failed-job store with its payload and error. A named owner gets an alert and can replay it.
severity: critical
stage: foundation
scope: project
applies_when: [background-jobs]
automation: assisted
evidence: [repo, runtime, cloud, human]
effort: s
group: Failure handling
related: [JOBS-001, JOBS-002, JOBS-005, ERR-001, IR-005]
origin: added
---

## Why it matters

When a web request fails, a user sees it. When a job fails for the last time, nobody does. The invoice was never sent, the refund never happened, and the first sign is a customer asking weeks later.

Many teams do have a failed-job list. It holds 14,000 entries, nobody has opened it in months, and old failures expire on their own. That is the same as having none.

## What good looks like

- Every queue sends exhausted jobs to a dead-letter queue, dead set or failed-jobs table.
- Each entry keeps the job name, the payload or a reference to it, the last error and the time.
- A new failure in an important queue alerts a named person or channel.
- The team can replay one job or a group of jobs after fixing the cause.
- Entries are kept long enough to be noticed and fixed, then removed on purpose.
- The list is short. Old entries have been replayed, discarded or explained.

## How to verify

1. Find where failed jobs go.

   ```bash
   grep -rniE "dead.?letter|redrive|deadletter|failed_jobs|removeOnFail|dead_max_jobs|dead_timeout|on\(['\"]failed" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist --exclude-dir=.git .
   ```

   Read any setting that deletes failures. `removeOnFail: true` in BullMQ throws the evidence away.

2. For SQS, check that each queue has a redrive policy, then count what is in the dead-letter queue. This needs read access to the account.

   ```bash
   aws sqs get-queue-attributes --queue-url "$QUEUE_URL" --attribute-names RedrivePolicy
   aws sqs get-queue-attributes --queue-url "$DLQ_URL" \
     --attribute-names ApproximateNumberOfMessages MessageRetentionPeriod
   ```

3. For other queues, open the dashboard or query the failed store. Record the count, the oldest entry and the most common errors. Laravel lists them with `php artisan queue:failed`.

4. Run it. Locally, enqueue a job that always throws and set its attempts to one or two. Confirm that it lands in the failed store with its error, then replay it.

5. Find the alert rule. Ask for the last alert it sent and what was done about it.

## Evidence to capture

- Each queue and where its exhausted jobs go.
- Production count, age of the oldest entry and top error types. Leave out personal data from payloads.
- The alert rule and who receives it.
- The result of the local failure and replay.

## Verdict

- **Pass**: Every important queue keeps its exhausted jobs, a new failure alerts a named owner, replay works, and there is no unexplained backlog.
- **Partial**: Failures are kept and can be replayed, but nobody is alerted, or there is a backlog older than 30 days with no explanation.
- **Fail**: Exhausted jobs disappear, or failures of important jobs sit in a store that nobody watches.

## How to fix

1. Turn on the store your queue already has: a redrive policy in SQS, the failed set in BullMQ, the Dead set in Sidekiq, `failed_jobs` in Laravel. Set how long entries are kept.
2. Report the final failure to your error tracker with the job name and id.

   ```ts
   worker.on("failed", (job, err) => {
     if (job && job.finishedOn) {
       Sentry.captureException(err, { tags: { queue: job.queueName, job: job.name }, extra: { jobId: job.id } });
     }
   });
   ```

3. Alert when the failed count rises for a queue that matters.
4. Clear the current backlog once. Group it by error, replay what still matters and discard the rest on purpose.
5. Write the replay steps in a short runbook.

Celery does not keep a dead-letter list for you. Configure one in the broker, or write to a table from the `task_failure` signal.

## Exceptions

- Jobs that a later run fully replaces, such as a cache refresh, may drop their failures. Repeated failure must still alert.
- If payloads hold sensitive data, store a reference to the record and keep the payload out of the failed store.

## Ask the human

- "Who looks at failed jobs, and when did they last do it?"
- "There are [count] failed jobs, the oldest from [date]. Are any of them work a customer is still waiting for?"

## References

- [Amazon SQS dead-letter queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)
- [Sidekiq: dead set](https://github.com/sidekiq/sidekiq/wiki/Error-Handling#dead-set)
