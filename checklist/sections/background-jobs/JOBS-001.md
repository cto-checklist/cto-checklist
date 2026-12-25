---
id: JOBS-001
title: Jobs are safe to run twice
question: "If your payment job runs twice tonight, does the customer get charged twice?"
summary: Running any job a second time with the same input leaves the system in the same state as running it once. Jobs that charge, email or call outside systems carry a key that blocks the duplicate.
severity: critical
stage: foundation
scope: project
applies_when: [background-jobs]
automation: assisted
evidence: [repo, runtime]
effort: m
group: Correctness
related: [JOBS-002, JOBS-006, JOBS-008, AUTH-010, PAY-002]
origin: added
---

## Why it matters

Most queues promise to deliver a job at least once. That means sometimes twice. A worker charges a card, then dies before it tells the queue it finished. The queue hands the same job to another worker, and the customer is charged again.

Retries, deploys and someone pressing "retry all" in the queue dashboard all do the same thing. If jobs are not safe to repeat, every one of those normal events can send duplicate emails, create duplicate orders or pay someone twice.

## What good looks like

- Every job that writes data gives the same end state after one run or two.
- Jobs that call a payment, email or other outside API pass an idempotency key when the provider supports one.
- The key comes from the business event, such as `invoice-123-reminder-1`. It is not generated inside the job, because a retry would then get a new key.
- A unique constraint or an atomic update enforces the rule. A read followed by a write does not, because two workers can both read "not done yet".
- At least the riskiest jobs have a test that runs them twice.

## How to verify

1. Find the job handlers.

   ```bash
   grep -rnE "new Worker\(|\.process\(|inngest\.createFunction|@shared_task|@app\.task|include Sidekiq::(Job|Worker)|< ApplicationJob|implements ShouldQueue|asynq\.HandlerFunc" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" --include="*.go" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   ```

2. For each handler, write down its side effects: rows inserted, counters changed, money moved, messages sent, outside APIs called. Rank them by the damage a duplicate would do.

3. Read the top five. Look for a unique constraint, an upsert, a conditional update (`UPDATE ... WHERE status = 'pending'`) or a provider idempotency key. Check where the key is created.

4. Run one of them twice. Use a local database and sandbox credentials for outside services. Enqueue the same payload twice, or call the handler twice from a test. Count the rows and the outgoing calls after each run.

5. Prove the crash case. Make the handler throw just after its side effect and before it returns, then let the queue retry it. The side effect must still have happened only once.

## Evidence to capture

- The list of jobs with side effects, and the file and line of each guard.
- Row counts and outgoing calls after one run and after two.
- The result of the crash test, or why it could not be run.

## Verdict

- **Pass**: Every job with a harmful side effect has an enforced guard, and at least the riskiest one was run twice locally with a single effect.
- **Partial**: The guards look right in the code but could not be proven by running them, or only low-harm jobs lack one.
- **Fail**: A job that moves money, messages customers or writes business data repeats its effect on a second run, or its only guard is a check that two workers can pass at once.

## How to fix

Start with the jobs that move money or contact customers. For database work, record the event key under a unique constraint in the same transaction as the change.

```sql
CREATE TABLE processed_events (
  event_key text PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);

BEGIN;
INSERT INTO processed_events (event_key) VALUES ('order-123-paid') ON CONFLICT DO NOTHING;
-- If no row was inserted, this event is already done. Roll back and return success.
UPDATE accounts SET credits = credits + 10 WHERE id = 42;
COMMIT;
```

For an outside call, send the same event key as the provider's idempotency key. Check how long the provider remembers it, and keep your retries inside that window. If the provider has no such feature, record the attempt before the call and send uncertain cases to a person or a reconciliation job.

A deduplicated job id in the queue helps, but it is not enough on its own. It stops the same job being added twice. It does not stop one job from running twice.

## Exceptions

- Jobs where a duplicate is harmless, such as warming a cache or rebuilding a search index, need no guard. Note them as reviewed.
- An outside system with no idempotency support can be accepted when a reconciliation step catches duplicates. Record who owns that step.

## Ask the human

- "Which jobs would hurt most if they ran twice?"
- "Have customers ever reported a duplicate charge, email or order?"

## References

- [Amazon SQS at-least-once delivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html)
- [BullMQ: idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs)
