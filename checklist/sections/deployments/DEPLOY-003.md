---
id: DEPLOY-003
title: Build and deploy pipeline is fast
question: "How long do your engineers wait for a build to finish?"
summary: The pipeline caches everything it safely can and goes from merge to live in under 10 minutes, with cache keys tied to the lockfile so a stale cache cannot ship.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, github]
effort: s
group: Build performance
related: [DEPLOY-001, ARCH-003, RR-003]
origin: rodric
source: voice-note-07
---

## Why it matters

A CI build should feel like building on your own machine. When it takes 25 minutes, people start something else and lose track of the change. They stack more commits into each deploy. Reviews wait on red and green ticks.

It hurts most in an outage. A 25-minute pipeline means at least 25 minutes of downtime for a one-character fix.

This item is about the CI pipeline. ARCH-003 covers how long the project takes to build on a laptop.

## What good looks like

- Merge to live in production takes under 10 minutes. Under 5 is the target.
- Installed dependencies are cached between runs.
- Cache keys include a hash of the lockfile.
- Docker builds reuse layers, and the Dockerfile copies the lockfile and installs before it copies the source.
- Compiler and bundler caches persist too (Turborepo, Next.js, Gradle, Cargo, Go).
- Independent jobs such as lint, test and build run side by side.

## How to verify

1. Measure real durations over the last 30 successful runs.

   ```bash
   gh run list -R "$OWNER/$REPO" --workflow "$DEPLOY_WORKFLOW" --status success --limit 30 \
     --json startedAt,updatedAt \
     --jq '[.[] | ((.updatedAt | fromdateiso8601) - (.startedAt | fromdateiso8601)) / 60] | sort
           | {runs: length, median_min: .[(length / 2 | floor)], slowest_min: .[-1]}'
   ```

   A run that waited for a manual approval will look slow. Leave it out. If build and deploy are separate workflows, add them up.

2. Find the slowest steps in one typical run.

   ```bash
   gh api "repos/$OWNER/$REPO/actions/runs/$RUN_ID/jobs" \
     --jq '.jobs[] | .name as $j | .steps[] | select(.completed_at != null and .started_at != null)
           | [((.completed_at | fromdateiso8601) - (.started_at | fromdateiso8601)), $j, .name] | @tsv' \
     | sort -rn | head -10
   ```

3. Check what is cached and how the keys are built.

   ```bash
   git grep -nIE "actions/cache|cache:|cache-from|cache-to|hashFiles|restore-keys|TURBO_" -- .github/workflows
   ```

   The setup actions for Node, Python, Go, Java and Ruby have their own cache option and hash the lockfile for you.

4. Confirm the cache is hit. Open the log of a recent run and look for "Cache restored" or "Cache hit". A cache that never hits is common.

   ```bash
   gh run view "$RUN_ID" -R "$OWNER/$REPO" --log | grep -iE "cache (hit|restored|not found)" | head
   ```

5. If the app ships as a container, read the Dockerfile. `COPY . .` above the install step throws the dependency layer away on every commit.

## Evidence to capture

- Median and slowest duration over the last 30 runs.
- The three slowest steps and how long each took.
- What is cached, the cache key, and a log line that shows a hit.
- Whether independent jobs run in parallel.

## Verdict

- **Pass**: Median merge-to-live time is under 10 minutes, dependencies are cached with a lockfile key, and the logs show cache hits.
- **Partial**: The median is between 10 and 15 minutes, or it is fast today with an obvious cache missing.
- **Fail**: The median is over 15 minutes, there is no caching at all, or a cache key ignores the lockfile.

## How to fix

Start with the slowest step from step 2. The usual wins, in order of value:

1. Turn on dependency caching.

   ```yaml
   - uses: pnpm/action-setup@v4
   - uses: actions/setup-node@v4
     with:
       node-version-file: .nvmrc
       cache: pnpm
   - run: pnpm install --frozen-lockfile
   ```

2. Reorder the Dockerfile. Copy the manifest and lockfile, install, then copy the source. Turn on the build cache with `cache-from: type=gha` and `cache-to: type=gha,mode=max` in `docker/build-push-action`.
3. Split lint, type check and tests into parallel jobs.
4. Build once. Promote the same artifact from staging to production when configuration is read at runtime.

## Exceptions

- Native mobile builds, large compiled projects and machine learning images take longer. Agree a target, write it down, and check against that.
- Long end-to-end suites may run after the deploy or on a schedule, as long as a fast set of critical tests still blocks it.
