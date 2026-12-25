---
id: JOBS-006
title: Workers finish or hand back their job before they shut down
question: "What happens to the job that is halfway through when you deploy?"
summary: On a stop signal a worker takes no new jobs, finishes or returns the current one, and exits before the platform kills it.
severity: recommended
stage: foundation
scope: project
applies_when: [background-jobs]
automation: auto
evidence: [repo, runtime]
effort: s
group: Running workers
related: [JOBS-001, JOBS-007, RES-005, DEPLOY-001, ENV-002]
origin: added
---

## Why it matters

Every deploy, scale-down and server replacement stops your workers. The platform sends a stop signal, waits a few seconds, then kills the process. A worker that ignores the signal dies in the middle of its job.

If you deploy ten times a day, that is ten chances a day to leave an import half done or a file half written. Some queues run the job again after a delay. Others lose it, because it was removed from the queue the moment the worker picked it up.

RES-005 checks that web servers finish open requests. This item checks the worker processes.

## What good looks like

- The worker handles the stop signal, which is `SIGTERM` on most platforms.
- It stops taking new jobs at once and lets the current ones finish.
- The platform's grace period is longer than the longest normal job.
- A job that cannot finish in time goes back to the queue or saves its progress.
- The signal reaches the worker process. A shell or package-manager wrapper does not swallow it.
- A job whose worker is killed outright is picked up again later.

## How to verify

1. Find the shutdown handling.

   ```bash
   grep -rnE "SIGTERM|SIGINT|worker\.close|signal\.Notify|enableShutdownHooks|stop_grace_period|terminationGracePeriodSeconds|stopTimeout" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist --exclude-dir=.git .
   ```

   Sidekiq and Celery handle `SIGTERM` themselves. Check their timeout settings.

2. Read how the worker starts in the `Dockerfile`, `Procfile` or platform config. `CMD npm run worker` and shell-form commands put another process in front of yours.

3. Compare the platform's grace period with real job durations. Docker allows 10 seconds by default and Kubernetes allows 30.

4. Run it. Start a job that takes about five seconds, then stop the worker while it is running.

   ```bash
   docker compose stop -t 30 worker
   docker compose logs --tail 50 worker
   docker inspect --format '{{.State.ExitCode}}' "$(docker compose ps -aq worker)"
   ```

   The log should show the job finishing. An exit code of 137 means the process was killed.

5. Test the bad case as well. Start another job, run `docker compose kill worker`, then start the worker again. The job should be picked up once the queue notices the loss.

## Evidence to capture

- The signal handler or library setting, with file and line.
- The grace period and the longest normal job duration.
- Logs and exit code from the graceful stop.
- What happened to the job after the hard kill.

## Verdict

- **Pass**: A running job finishes or returns to the queue on a stop signal, the worker exits before the grace period ends, and a hard-killed job is recovered.
- **Partial**: The handling is there but could not be tested, or it works for short jobs while some normal jobs outlast the grace period.
- **Fail**: The worker ignores the signal or never receives it, or a job is lost or left half done after a normal deploy.

## How to fix

Close the worker on `SIGTERM` and let the current job finish.

```ts
// BullMQ: close() stops taking jobs and waits for the active ones
process.on("SIGTERM", async () => {
  await worker.close();
  await db.end();
  process.exit(0);
});
```

Start the process directly in the container, with the array form of `CMD`.

```dockerfile
CMD ["node", "dist/worker.js"]
```

Raise the grace period above your longest normal job: `stop_grace_period` in Compose, `terminationGracePeriodSeconds` in Kubernetes, `stopTimeout` in ECS. For jobs that run for many minutes, do not chase a bigger number. Split them into small jobs or save progress as they go.

Celery acknowledges a task before it runs by default, so a hard-killed task is lost. Once the task is safe to repeat, look at `acks_late` together with `task_reject_on_worker_lost`.

## Exceptions

- Platforms that run each job as its own function call manage shutdown for you. Check the maximum duration instead.
- Jobs that finish in milliseconds and are safe to repeat carry little risk. Recovery after a hard kill is enough.

## Ask the human

- "What is the longest job you expect a deploy to interrupt?"
- "Do people avoid deploying while certain jobs are running?"

## References

- [BullMQ: graceful shutdown](https://docs.bullmq.io/guide/workers/graceful-shutdown)
- [Kubernetes: termination of Pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination)
- [Celery: task_reject_on_worker_lost](https://docs.celeryq.dev/en/stable/userguide/configuration.html#task-reject-on-worker-lost)
