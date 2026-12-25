---
id: JOBS-007
title: Every job has a time limit that really stops the work
question: "Can one stuck job hold a worker slot until someone restarts the server?"
summary: Each job type has a maximum run time based on how long it normally takes. When it passes the limit the work stops, the slot is freed and the failure is recorded.
severity: recommended
stage: foundation
scope: project
applies_when: [background-jobs]
automation: auto
evidence: [repo, runtime]
effort: s
group: Running workers
related: [JOBS-002, JOBS-005, JOBS-006, JOBS-008, RES-002]
origin: added
---

## Why it matters

A job waits on a connection that never answers. It does not fail, so nothing retries it and no error is logged. It just holds a worker slot. With five slots, five stuck jobs stop the whole queue while every worker still looks healthy.

The queue's own lock can make it worse. If the queue decides a job is lost after five minutes, and the job normally takes six, a second worker starts the same job while the first is still running.

## What good looks like

- Every job type has a time limit, from a shared default or its own setting.
- The limit is based on real durations, for example a few times the slow normal case.
- Hitting the limit cancels the work. A timeout that only gives up waiting leaves the old work running.
- Network and database calls inside the job have their own, shorter limits (RES-002).
- The queue's lock or visibility timeout is longer than the job's limit, or the worker renews it.

## How to verify

1. Find the limits.

   ```bash
   grep -rnE "time_limit|soft_time_limit|job_timeout|retry_after|visibility_timeout|VisibilityTimeout|lockDuration|activeDeadlineSeconds|timeout-minutes|AbortController|AbortSignal\.timeout|context\.WithTimeout|\\\$timeout" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist --exclude-dir=.git .
   ```

2. List the job types with no limit. Check the library's default for the installed version. BullMQ has no built-in job timeout. A GitHub Actions job runs for up to 360 minutes unless `timeout-minutes` is set.

3. Compare each limit with recent durations from logs or the queue dashboard. Then compare it with the queue's lock or visibility timeout.

4. Run it. Start a local server that accepts connections and never answers, and point a job's outside call at it.

   ```bash
   node -e 'require("net").createServer(() => {}).listen(9999)'
   ```

   Enqueue one job. Record when it is stopped, how it is reported, and whether the worker then takes the next job.

5. Check that the work has really stopped. Look for log lines or database writes from the timed-out job after the timeout.

## Evidence to capture

- A table of job type, normal duration, time limit and queue lock.
- Job types with no limit.
- Timing and final state of the hung job.
- Whether any work continued after the limit.

## Verdict

- **Pass**: Every job type has a limit that fits its real duration, the queue lock fits that limit, and a hung job was stopped and its slot freed.
- **Partial**: Limits exist but were not proven by a run, or a few low-risk job types have none.
- **Fail**: A hung job can hold a slot forever, the timeout leaves the work running, or the queue hands out a job while a healthy worker is still on it.

## How to fix

Set a default limit where jobs are dispatched. Pass a cancel signal into the work so it can stop.

```ts
const LIMIT_MS = 60_000;

const worker = new Worker("reports", async (job) => {
  const signal = AbortSignal.timeout(LIMIT_MS);
  const res = await fetch(job.data.sourceUrl, { signal });
  const rows = await res.json();
  for (const row of rows) {
    signal.throwIfAborted(); // stop between units of work
    await saveRow(row);
  }
}, { connection });
```

Code that is busy on the CPU cannot check a signal. Run it in a separate process that can be killed.

Celery has `soft_time_limit` and `time_limit`. Laravel has `$timeout`, which must be shorter than the connection's `retry_after`. A Kubernetes Job has `activeDeadlineSeconds`. For SQS, set the visibility timeout above the job limit, or extend it while the job runs.

If a job needs hours, split it into small jobs. Short jobs are easier to time out, retry and deploy around.

## Exceptions

- A stream consumer that is meant to run forever needs no total limit. Put a limit on each message and alert when progress stops.
- A rare long migration or backfill can run with a high limit while someone is watching it.

## Ask the human

- "What is the longest any of these jobs should ever take?"
- "Do you ever restart workers to get a queue moving again?"

## References

- [BullMQ: timeout jobs](https://docs.bullmq.io/patterns/timeout-jobs)
- [Amazon SQS visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)
- [Laravel: job expirations and timeouts](https://laravel.com/docs/queues#job-expirations-and-timeouts)
