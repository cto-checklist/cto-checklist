---
id: JOBS-002
title: Failed jobs retry with growing delays and a limit
question: "When a provider goes down for ten minutes, do your jobs wait it out, give up, or hammer it?"
summary: Every queue has an explicit retry policy with a growing delay, some randomness and a maximum number of attempts. Errors that can never succeed are not retried.
severity: recommended
stage: foundation
scope: project
applies_when: [background-jobs]
automation: auto
evidence: [repo, runtime]
effort: s
group: Failure handling
related: [JOBS-001, JOBS-003, JOBS-007, RES-003]
origin: added
---

## Why it matters

Queue libraries have very different defaults. Some never retry, so a two-second network error silently loses a welcome email or an invoice. Others retry at once, use up every attempt in a second, and give up while the provider is still down.

The other extreme is a job with no limit. One bad payload fails forever, takes a worker slot each time, and hides real errors under thousands of identical ones.

## What good looks like

- The retry policy is written in the code or queue config. Nobody relies on a default they have not read.
- The delay grows between attempts, and some randomness spreads the retries out.
- There is a maximum number of attempts, and the total window outlasts a normal provider outage.
- Permanent errors, such as invalid input or a deleted record, stop at once.
- After the last attempt the job goes to the failed-job store (JOBS-003).

## How to verify

1. Find the retry settings.

   ```bash
   grep -rnE "attempts|backoff|max_retries|retry_backoff|autoretry_for|sidekiq_options|retry_on|discard_on|maxReceiveCount|MaxRetry|\\\$tries" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" --include="*.go" \
     --include="*.yml" --include="*.yaml" --include="*.tf" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   ```

2. Match the settings to the list of queues and jobs. For any job with no setting, look up the default for the installed version of the library. For example, BullMQ does not retry unless `attempts` is set. Sidekiq retries 25 times over about 20 days.

3. Work out the total retry window for the important jobs. Three attempts one second apart do not survive a ten-minute outage.

4. Read how handlers treat errors. A `catch` that logs and returns tells the queue the job succeeded, so it will never be retried.

5. Run it. Start a worker locally and point one job at an address that refuses connections, such as `http://127.0.0.1:9`. Record the time of each attempt. Then send a payload that can never be valid and count the attempts.

## Evidence to capture

- A table of job or queue, attempts, delay strategy and total window.
- Timestamps of the attempts from the local run.
- Handlers that swallow errors, with file and line.
- The number of attempts made for a permanently invalid payload.

## Verdict

- **Pass**: Every queue has a known policy with growing delays and a limit, no important handler hides its errors, and a local run shows the expected attempts.
- **Partial**: Retries are limited and spaced, but there is no randomness, permanent errors are retried too, or the behaviour could not be proven by running it.
- **Fail**: An important job is never retried, is retried forever, is retried with no delay, or reports success after an error.

## How to fix

Set one default for the whole queue, then override it for the few jobs that need something else.

```ts
// BullMQ
const queue = new Queue("email", {
  connection,
  defaultJobOptions: {
    attempts: 8,
    backoff: { type: "exponential", delay: 5000, jitter: 0.5 },
  },
});

// Inside the handler: do not retry what can never work
if (!user) throw new UnrecoverableError(`User ${job.data.userId} no longer exists`);
```

With these values the last retry comes roughly five to ten minutes after the first failure. Raise the attempts or the starting delay for jobs that must survive a longer outage.

In Celery, use `autoretry_for`, `retry_backoff=True` and `max_retries`. In Rails, use `retry_on` and `discard_on`. For SQS, set `maxReceiveCount` on the redrive policy.

Make the job safe to repeat (JOBS-001) before you raise the number of attempts.

## Exceptions

- A job that is stale within seconds, such as a live price refresh, can skip retries when the next run replaces it.
- A frequent scheduled task may use its next run as the retry. Its heartbeat (JOBS-004) must still catch repeated failure.

## Ask the human

- "How long can your main outside providers be down before a job should give up?"
- "Which jobs must never be dropped, even after a day of failures?"

## References

- [BullMQ: retrying failing jobs](https://docs.bullmq.io/guide/retrying-failing-jobs)
- [Celery: automatic retry for known exceptions](https://docs.celeryq.dev/en/stable/userguide/tasks.html#automatic-retry-for-known-exceptions)
- [Sidekiq: error handling](https://github.com/sidekiq/sidekiq/wiki/Error-Handling)
