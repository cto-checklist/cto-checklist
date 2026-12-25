---
id: JOBS-004
title: Every scheduled job reports in, and silence raises an alert
question: "If your nightly job stopped running three weeks ago, how would you know?"
summary: Each important scheduled task sends a heartbeat when it finishes its work. A monitor outside the scheduler alerts a person when the heartbeat is late or missing.
severity: critical
stage: foundation
scope: project
applies_when: [background-jobs]
automation: assisted
evidence: [repo, cloud, saas, human]
effort: s
group: Monitoring
related: [JOBS-005, JOBS-008, MON-006, HA-003, DNS-005]
origin: added
---

## Why it matters

Error tracking tells you about jobs that ran and failed. It says nothing about a job that never started. The server was rebuilt without its crontab, the scheduler was paused, or a timezone change moved the run. No error appears, because no code ran.

These are often the jobs you need most: backups, certificate renewals, billing runs, data exports. You find out on the day you need the backup, or when a customer asks why they were never billed.

## What good looks like

- There is one list of scheduled jobs, with the schedule and owner of each.
- Each important job calls a monitor after its real work succeeds.
- The monitor knows the schedule and allows a sensible delay before it alerts.
- The monitor runs outside the machine and scheduler it is watching.
- The alert reaches a person, and somebody has tested it.
- The heartbeat is sent only on success. A job that crashes halfway stays silent and triggers the alert.

## How to verify

1. List every schedule in code and config.

   ```bash
   grep -rnE "cron|schedule|repeat:|beat_schedule|every\(|@Scheduled|rate\(" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" --include="*.go" --include="*.java" \
     --include="*.yml" --include="*.yaml" --include="*.toml" --include="*.json" --include="*.tf" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist .
   ```

2. List what is scheduled on the platform. Use the lines that fit.

   ```bash
   crontab -l
   systemctl list-timers --all
   kubectl get cronjobs --all-namespaces
   gh run list --repo "$OWNER/$REPO" --event schedule --limit 50
   ```

   Compare the two lists. A schedule that lives only on a server is a finding in itself.

3. Look for the heartbeat call in each important job, or for a scheduler integration that does it.

   ```bash
   grep -rniE "hc-ping|healthchecks|heartbeat|cronitor|withMonitor|captureCheckIn|sentry_sdk\.crons|deadmanssnitch" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist --exclude-dir=.git .
   ```

   Confirm the call comes after the work and does not run when the work fails.

4. Open the monitoring tool. For each job, compare the expected schedule with the last check-in.

5. Prove the alert. With permission, create a test monitor with a one-minute schedule, send one heartbeat, then stop. Record when the alert arrives and who receives it.

## Evidence to capture

- A table of job, schedule, owner, monitor and last check-in.
- Scheduled jobs with no monitor.
- The time between the missed heartbeat and the alert.

## Verdict

- **Pass**: Every important scheduled job has a success heartbeat, the monitor is independent of the scheduler, and a missed run has been shown to alert a person.
- **Partial**: The most important jobs are covered but some are missing, or the monitors exist and the alert was never tested.
- **Fail**: A backup, billing, renewal or other important job can stop without anyone being told, or nobody can list the scheduled jobs.

## How to fix

Use Healthchecks, Cronitor, Sentry Crons or an equivalent. The simplest version is one extra call at the end of the job.

```bash
# Runs only when backup.sh exits with 0
0 3 * * * /opt/app/backup.sh && curl -fsS -m 10 --retry 5 -o /dev/null "$HEARTBEAT_URL"
```

Define `HEARTBEAT_URL` where cron can read it, because cron does not load your shell profile. Set the monitor to the same schedule and timezone. Start with a grace period a little longer than the slowest normal run.

Begin with backups, billing and certificate renewal. Move any schedule that exists only on a server into the repo.

Take care with scheduled GitHub Actions workflows. GitHub can delay or drop runs under load, and it disables schedules in public repositories after 60 days without activity.

## Exceptions

- A job that runs every minute or so can share a monitor on its result, such as "the newest sync is less than 10 minutes old".
- Housekeeping whose absence harms nobody for months can go without. Mark it as low importance in the list.

## Ask the human

- "Which scheduled jobs would hurt you if they had not run for a week?"
- "Are there cron jobs on any server that are not in this repository?"

## References

- [Healthchecks.io: monitoring cron jobs](https://healthchecks.io/docs/monitoring_cron_jobs/)
- [Sentry: cron monitoring](https://docs.sentry.io/product/crons/)
- [GitHub Actions: the schedule event](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
