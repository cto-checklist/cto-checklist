---
id: JOBS-009
title: Jobs and the data they depend on are saved together
question: "The order was saved, but the job to fulfil it was not. What notices?"
summary: Jobs are queued only once the related data is committed. For work that must happen, a crash between saving the data and queueing the job cannot lose the job.
severity: recommended
stage: growth
scope: project
applies_when: [background-jobs, database]
automation: assisted
evidence: [repo, runtime]
effort: m
group: Correctness
related: [JOBS-001, JOBS-003, JOBS-005, PAY-009, DB-001]
origin: added
---

## Why it matters

Your database and your queue are usually two systems. If you queue the job inside a transaction, a fast worker can pick it up before the commit and find no record. If the transaction then rolls back, the job acts on something that never existed, such as a receipt for an order that was not placed.

If you queue the job after the commit, a crash in between leaves an order with no job. No queue alert fires, because the queue never knew about it.

## What good looks like

- Jobs are not sent to an outside queue from inside an open transaction.
- Jobs that must not be lost are written to the database in the same transaction as the data, or a sweep finds records whose job is missing.
- A failed enqueue is reported. It is not swallowed.
- Workers load the current record by id. They do not trust an old copy in the payload.

## How to verify

1. Find where jobs are queued and where transactions are opened.

   ```bash
   grep -rnE "\.add\(|\.delay\(|\.apply_async\(|perform_async|perform_later|dispatch\(|SendMessageCommand|\.enqueue\(" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" --include="*.go" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   grep -rnE "transaction\(|\\\$transaction|transaction\.atomic|DB::transaction|BeginTx|on_commit|after_commit|afterCommit|outbox" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" --include="*.go" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   ```

2. Trace the three most valuable flows, such as sign-up, order and payment webhook. For each, mark where the commit happens and where the job is queued. Follow helper functions, since the transaction is often opened a few calls up.

3. Check whether the queue lives in the same database. A Postgres-backed queue can save both together, if it is called with the same transaction.

4. Test the rollback. Locally, throw an error after the enqueue and before the commit. No job should run.

5. Test the crash. Stop the queue store, then run the flow.

   ```bash
   docker compose stop redis
   # place an order through the app, then bring the store back
   docker compose start redis
   ```

   Either the whole request fails cleanly, or the order is saved and its job runs later. An order that is saved with no job is the failure you are looking for.

## Evidence to capture

- For each flow, the file and line of the commit and of the enqueue.
- The result of the rollback test.
- The state of the record and the queue after the queue store came back.
- The sweep or outbox process, if there is one.

## Verdict

- **Pass**: No important flow queues a job before the commit, and the outage test shows that work that must happen is recovered.
- **Partial**: Jobs are queued after the commit, but nothing recovers a job lost in the gap, or the behaviour could not be tested.
- **Fail**: Jobs for important flows are queued inside an open transaction to a separate queue, or enqueue errors are swallowed.

## How to fix

Move the enqueue to after the commit first. Most frameworks have a hook: `transaction.on_commit` in Django, `after_commit` in Rails, `afterCommit()` in Laravel. This stops jobs running too early.

For work that must never be lost, pick one of these:

1. Use a queue that lives in your database, and add the job through the same transaction.
2. Write an outbox row with the data. A small relay process reads the rows and sends them to the queue.
3. Run a sweep every few minutes that finds records stuck without a job.

```sql
-- The sweep: paid orders with no fulfilment after five minutes
SELECT id FROM orders
WHERE status = 'paid' AND fulfilment_started_at IS NULL
  AND paid_at < now() - interval '5 minutes';
```

The sweep is the cheapest place to start. It can queue the same job twice, and so can a relay, so the jobs must be safe to repeat (JOBS-001).

## Exceptions

- Work that can be lost without harm, such as an analytics event, only needs to be queued after the commit.
- If the caller is told about the failure and safely retries the whole request, no outbox is needed. Webhook senders that retry on an error work this way.

## Ask the human

- "Which jobs must happen without exception once the record is saved?"
- "Do you ever fix records by hand because their job never ran?"

## References

- [Django: performing actions after commit](https://docs.djangoproject.com/en/stable/topics/db/transactions/#performing-actions-after-commit)
- [Laravel: jobs and database transactions](https://laravel.com/docs/queues#jobs-and-database-transactions)
