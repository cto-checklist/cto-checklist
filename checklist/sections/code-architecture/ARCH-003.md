---
id: ARCH-003
title: Builds take a couple of minutes, and seconds when cached
question: "How long does your build take, and is anyone bothered?"
summary: A clean build finishes in under three minutes, a repeat build with nothing changed finishes in under 30 seconds, and caching works both locally and in CI.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [runtime, repo, ci, github]
effort: m
group: Build speed
related: [DEPLOY-003, DEP-007, FLOW-003]
origin: rodric
source: voice-note-20
---

## Why it matters

A two-minute build gets run before every push. A twelve-minute build gets skipped, and errors turn up in CI or in production. People start something else while they wait, and lose their train of thought each time.

It also sets how fast you can fix an outage. If the build takes fifteen minutes, so does every hotfix, while customers wait. DEPLOY-003 covers the whole pipeline. This item is about the build itself.

## What good looks like

| Build | Goal | Limit |
|---|---|---|
| Clean, no cache | 2 minutes | 3 minutes |
| Nothing changed, cached | a few seconds | 30 seconds |

- The build tool's cache is on, and CI restores it between runs.
- A change in one package of a monorepo does not rebuild the others.
- Type checks, lint and build can run in parallel.
- Someone would notice if the build time doubled.

## How to verify

1. Work in a fresh clone, so you do not delete anyone's local files.

   ```bash
   git clone "$REPO_URL" build-timing && cd build-timing
   time pnpm install --frozen-lockfile
   ```

   Use the project's own package manager and build command. Record the install time apart from the build.

2. Time a clean build. A shared remote cache can make it look faster, so turn it off for this run. In Turborepo, `--force` ignores the cache.

   ```bash
   time pnpm build
   ```

3. Run it again with no change. This is the cached time.

   ```bash
   time pnpm build
   ```

4. Change one line in one file, build again and note the time. This is the number developers feel. Undo the change.

5. Look at CI. This prints minutes per run for the last 20.

   ```bash
   gh run list --workflow "$WORKFLOW_FILE" --status success --limit 20 --json startedAt,updatedAt \
     | jq '.[] | ((.updatedAt|fromdate) - (.startedAt|fromdate)) / 60 | round'
   ```

   Open one run and see which step takes longest.

6. Check for caching.

   ```bash
   ls turbo.json nx.json 2>/dev/null
   grep -rnE "actions/cache|cache:|cache-from|TURBO_|\.next/cache" .github/workflows 2>/dev/null
   ```

   A cache that is set up can still miss every time. Read a CI log and look for a cache hit.

## Evidence to capture

- Install, clean, cached and one-line-change times, and the machine used.
- Median CI build time and the slowest step.
- Caches configured, and proof that they hit.

## Verdict

- **Pass**: Clean build under 3 minutes, cached under 30 seconds, and CI logs show cache hits.
- **Partial**: Clean build between 3 and 5 minutes, or cached between 30 seconds and 1 minute, or local builds are fast while CI starts from zero each time.
- **Fail**: Clean build over 5 minutes, cached build over 1 minute, or no caching at all on a build that takes more than 3 minutes.

## How to fix

1. Measure first. Turborepo can write a summary with `--summarize`, and most bundlers have a profile option.
2. Cache dependencies in CI. `actions/setup-node` does it with `cache: pnpm`.
3. Cache build output. Use Turborepo for a monorepo (DEP-007), and keep `.next/cache` or its equivalent between runs.
4. Run type checking and linting as separate parallel jobs, not inside the build.
5. In Docker, copy the lockfile and install before you copy the source, so the install layer is reused.
6. Move to faster tools where it is a small change, such as Vite or esbuild for an old webpack setup.
7. Remove large dependencies you hardly use.

Then add a time limit to the CI job, so slow growth gets noticed.

## Exceptions

- Mobile apps, Rust, C++ and very large monorepos have slower clean builds. Agree on a limit and hold the cached build to it.
- A project with no build step passes. Say so.

## Ask the human

- "Do people run the build before they push, or wait for CI to tell them?"
- "What is the longest you have waited for a hotfix to build?"
