---
id: COST-006
title: Services that can run away have a hard spending limit
question: "A bug calls your AI provider in a loop all night. What stops it?"
summary: Each service billed by usage has something that stops or slows spending by itself, such as a provider spend cap, a quota, a scaling maximum or a limit in the app. An alert alone does not count.
severity: critical
stage: foundation
scope: [org, project]
applies_when: []
automation: assisted
evidence: [repo, cloud, saas, runtime]
effort: m
group: Hard limits
related: [COST-001, COST-002, RATE-001, LST-008, FF-002, LLM-009]
origin: added
---

## Why it matters

A retry bug starts at 23:00. The budget alert arrives at 02:00 and everyone is asleep. By 08:00 the AI provider has billed five months of normal use. The alert worked. Nothing was there to act on it.

The same happens with SMS. Attackers use sign-up forms to send thousands of messages to premium numbers they earn money from. Every message looks like a valid verification code.

LLM-009 covers limits per account on AI features. This item covers the total bill for every usage-billed service.

## What good looks like

- Every usage-billed service has a named limit that acts without a human.
- API keys are separate for each app and environment, and dev and staging have low caps.
- Autoscaling, serverless concurrency and worker counts have a maximum.
- Features that cost money per use have a limit per user and per day in the app.
- Retries stop after a fixed number of attempts.
- When a limit is reached, the feature degrades and the rest of the app keeps working. Someone gets an alert.

## How to verify

1. List the usage-billed services (COST-002). For each one, write down what would stop it. "We get an email" is not an answer.

2. Check scaling limits in the infrastructure code.

   ```bash
   grep -rnE "max_size|max_capacity|maxReplicas|max_instance_count|max-instances|reserved_concurrent_executions|maxScale" \
     --include="*.tf" --include="*.yml" --include="*.yaml" --include="*.json" --include="*.toml" \
     --exclude-dir=node_modules . | head -20
   ```

   A missing maximum means the platform's default applies. Look that default up.

3. Find the code that calls each paid API. Check for a limit on output size, a limit on retries, and a check of the user's quota before the call.

   ```bash
   grep -rnE "max_tokens|maxTokens|max_completion_tokens|max_output_tokens|maxRetries|max_retries|retries" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.go" --include="*.rb" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor . | head -20
   ```

4. In each provider's dashboard, read the spend limit or quota for each key. Check whether it blocks requests or only sends a notice. Providers use similar words for both.

5. Prove one limit works. Locally, point the app at a stub for the paid API and set the per-user limit to 3. Call the feature five times. Calls four and five must be refused without reaching the stub.

6. Make the stub return errors. Count the attempts for one request. It should stop after a few.

## Evidence to capture

- A table: service, limit, where it is set, whether it blocks or only notifies.
- The maximum for each autoscaled service.
- Results of the limit test and the retry test.
- The worst possible cost of one night with every limit reached.

## Verdict

- **Pass**: Every usage-billed service has a limit that acts by itself, scaling has maximums, and a tested limit blocked the extra calls.
- **Partial**: The most expensive service is capped but a named smaller one is not, or limits are set and none was tested.
- **Fail**: A service that could run up a serious bill has only alerts, retries never stop, or production and dev share one uncapped key.

## How to fix

1. Set caps in the provider dashboards first. For prepaid services, turn off automatic top-up or limit it.
2. Create one key per app and environment, with a small cap on everything that is not production.
3. Set a maximum on every autoscaler, about three times normal peak.
4. Add a daily counter in the app before each paid call:

   ```ts
   const day = new Date().toISOString().slice(0, 10);
   const key = `ai:${userId}:${day}`;
   const used = await redis.incr(key);
   if (used === 1) await redis.expire(key, 172800);
   if (used > DAILY_LIMIT) throw new QuotaExceeded();
   ```

5. Add a kill switch for each expensive feature (FF-002).
6. For SMS, allow only the countries you serve and rate limit the sign-up form.

Choose limits high enough that a good sales day never reaches them. Alert at 70% of the cap so you can raise it in time.

## Exceptions

- Some core services, such as the main database, should never be cut off by a cost limit. Use alerts there and write down the decision.
- Several cloud providers offer no true spend cap. Use quotas and scaling maximums, and note the remaining risk.

## Ask the human

- "Which paid APIs have automatic top-up turned on, and what is the maximum?"
- "If a limit were reached during a busy hour, who could raise it?"
