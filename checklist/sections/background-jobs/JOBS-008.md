---
id: JOBS-008
title: A scheduled job cannot overlap itself
question: "Your five-minute job took six minutes. Are two copies running now?"
summary: When a scheduled run is still going at the next start time, or two servers fire the same schedule, only one copy does the work.
severity: recommended
stage: foundation
scope: project
applies_when: [background-jobs]
automation: auto
evidence: [repo, runtime, cloud]
effort: s
group: Correctness
related: [JOBS-001, JOBS-004, JOBS-007, HA-002]
origin: added
---

## Why it matters

A sync that runs every five minutes takes 40 seconds for a year. Then the data grows and it takes six minutes. The second copy starts while the first is running. Both slow each other down, a third joins, and the database runs out of connections.

The other way to get two copies is to add a second server. If the schedule lives inside the app process, every instance fires it. The daily digest goes out twice on the day you scale up.

## What good looks like

- Each schedule has a deliberate rule for overlap: skip, wait or replace.
- The rule holds across every server, not only inside one process.
- Adding an app instance does not add a scheduler.
- The lock is released when the holder crashes, so one crash cannot block the job forever.
- Skipped runs are visible, because constant skipping means the job is too slow for its schedule.

## How to verify

1. Find schedules that run inside the app process.

   ```bash
   grep -rnE "node-cron|cron\.schedule|@Cron\(|setInterval\(|BackgroundScheduler|@Scheduled|gocron|robfig/cron|rufus-scheduler" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.go" --include="*.java" \
     --include="package.json" --include="go.mod" --include="Gemfile" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   ```

   For each one, check how many instances of that process run in production.

2. Find the overlap protection.

   ```bash
   grep -rnE "flock|advisory_lock|advisory_xact_lock|withoutOverlapping|onOneServer|concurrencyPolicy|redlock|ShedLock|SchedulerLock|^concurrency:" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist --exclude-dir=.git .
   ```

3. On Kubernetes, read the policy of each CronJob. The default is `Allow`, which permits overlap.

   ```bash
   kubectl get cronjobs --all-namespaces \
     -o custom-columns=NAMESPACE:.metadata.namespace,NAME:.metadata.name,SCHEDULE:.spec.schedule,POLICY:.spec.concurrencyPolicy
   ```

4. Compare recent run times with the interval. A job that uses more than half of its interval will overlap one day.

5. Run it. Locally, slow the job down so it lasts 30 seconds, then start it in two terminals or two app instances. Only one should do the work. Then kill the holder with `kill -9` and confirm that the next run can start.

## Evidence to capture

- A table of schedule, interval, normal duration and overlap rule.
- The number of production instances that run each in-process scheduler.
- Output from the two-copy run and from the run after the crash.

## Verdict

- **Pass**: Every schedule that could do harm is limited to one copy across all servers, and a local run proved both the block and the recovery after a crash.
- **Partial**: Protection exists but was not tested, or it works on one server only and there is one server today.
- **Fail**: Two copies of a harmful job can run at once, every app instance fires the schedule, or a crashed holder blocks the job until someone clears the lock by hand.

## How to fix

Use the control your scheduler already has.

- Kubernetes: `concurrencyPolicy: Forbid`.
- Laravel: `->withoutOverlapping()->onOneServer()`, with a shared cache store.
- GitHub Actions: a `concurrency` group on the workflow.
- Cron on one Linux server: `flock`, which skips the run when the lock is held.

```bash
*/5 * * * * flock -n /var/lock/app-sync.lock /opt/app/sync.sh
```

For a job that can start on several servers and already uses Postgres, take an advisory lock.

```sql
-- Keep this session open for the whole job. Exit if it returns false.
SELECT pg_try_advisory_lock(hashtext('nightly-sync'));
```

This lock belongs to the database session, so it goes away if the job crashes. It does not work through a pooler in transaction mode, such as PgBouncer. Use a direct connection there.

Locks with an expiry time can lapse while a slow job is still running. Keep the job safe to run twice (JOBS-001) and give it a time limit (JOBS-007) as well.

## Exceptions

- Jobs that split their work safely, for example with `SELECT ... FOR UPDATE SKIP LOCKED`, can overlap by design.
- Read-only jobs that take seconds and run once a day need no lock. Say so in the job list.

## Ask the human

- "Is this scheduler running in every app instance, or only one?"
- "Which of these jobs would do damage if two copies ran together?"

## References

- [Kubernetes: CronJob concurrency policy](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/#concurrency-policy)
- [PostgreSQL: advisory locks](https://www.postgresql.org/docs/current/explicit-locking.html#ADVISORY-LOCKS)
- [Laravel: preventing task overlaps](https://laravel.com/docs/scheduling#preventing-task-overlaps)
