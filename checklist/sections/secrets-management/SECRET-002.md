---
id: SECRET-002
title: Secrets are loaded into the process environment
question: "Does your app get its database password from its environment, or from a file someone copied there?"
summary: The platform puts secrets into the environment of the running process at start, and the app reads them from there through one config module that checks they are all present.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, runtime, cloud]
effort: s
group: Secret storage
related: [SECRET-001, SECRET-003, SECRET-008, ENV-006, GIT-003]
origin: rodric
source: voice-note-21
legacy_ids: [SEC-002]
---

## Why it matters

When secrets arrive through the environment, the same build runs anywhere and holds nothing worth stealing. When the app loads them its own way, each service does it differently. One reads a file, one has a fallback value in code, one calls the manager in the middle of a request.

The fallback is the nasty one. `process.env.JWT_SECRET || "dev-secret"` works everywhere. One day the variable is missing in production, and your sessions are signed with a string that is in the repo.

This item is about how secrets get into the process. SECRET-003 is about what is left on the disk.

## What good looks like

- The platform injects secrets when it starts the process.
- One config module reads and checks them. The rest of the code imports from it.
- A missing secret stops the app at startup, and the message names the variable.
- No secret has a default value in code.
- `dotenv` or similar is used only in local development.
- Secrets are never passed as command line arguments, where any user on the machine can see them.

## How to verify

1. Find every place that reads the environment. Most should be in one file.

   ```bash
   git grep -nE "process\.env|import\.meta\.env|os\.environ|os\.getenv|os\.Getenv|ENV\[|getenv\(" \
     | cut -d: -f1 | sort | uniq -c | sort -rn | head -20
   ```

2. Find default values for secrets.

   ```bash
   git grep -nEi "(secret|password|token|api_?key|private_?key)[]a-z0-9_'\")]*[[:space:]]*(\|\||\?\?|,|or)[[:space:]]*['\"][^'\"]+['\"]"
   ```

   A default used only by tests is fine. Anything production code can reach is not.

3. Find file loaders and check they are limited to development.

   ```bash
   git grep -nE "dotenv|load_dotenv|godotenv|--env-file"
   ```

4. Read how production injects values: `secretKeyRef` in Kubernetes, `--set-secrets` in Cloud Run, `secrets` in an ECS task definition, or the platform's variables page.

5. Prove it. Take the production build, run it in an empty folder with no `.env`, and pass the variables through the environment. It must start.

   ```bash
   docker run --rm --env-file ./local-test.env "$IMAGE"
   ```

   Here Docker reads the file on your machine and passes only variables. Nothing is copied into the container.

6. Remove one secret from that list and start again. It must stop with a clear message.

## Evidence to capture

- The config module, and how many other files read the environment directly.
- Any secret with a default value, with file and line. Do not copy the value.
- How production injects secrets.
- The startup message for a missing secret.

## Verdict

- **Pass**: The platform injects secrets, one module validates them, no secret has a default, and the app refuses to start without one.
- **Partial**: Secrets come from the environment, but reads are scattered, or a missing one is noticed only on first use.
- **Fail**: Production loads secrets from a file or from code, or any secret falls back to a value in the repo.

## How to fix

Create one module, validate at startup, and delete the defaults.

```ts
// config.ts: the only file that reads process.env
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Bad config:", Object.keys(parsed.error.flatten().fieldErrors).join(", "));
  process.exit(1);
}
export const config = parsed.data;
```

Print the names of the bad variables and never their values. If a default secret was ever live in production, treat it as leaked and replace it.

Keep the environment private. Do not send it to the error tracker, and do not print it on a debug page.

## Exceptions

- Fetching secrets from the manager's SDK at startup, straight into memory, is an accepted equivalent. It allows a change without a redeploy.
- Secrets mounted in memory as files are covered in SECRET-003.

## Ask the human

- "Does production use a `.env` file anywhere?"
