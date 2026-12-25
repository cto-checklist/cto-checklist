---
id: AGENT-003
title: Coding agents cannot reach production
question: "Your agent runs a cleanup script tonight. Which database is it connected to?"
summary: The environment a coding agent runs in holds no production credentials, no production database access and no cloud login that can change production.
severity: critical
stage: foundation
scope: [org, project]
applies_when: [coding-agents]
automation: assisted
evidence: [repo, runtime, cloud, human]
effort: m
group: Limits
related: [AGENT-004, AGENT-005, ACCESS-002, DB-004, DB-005, SECRET-005, SECRET-006]
origin: added
---

## Why it matters

A coding agent on a laptop runs as the person who started it. If that person is logged in to the production cloud account, so is the agent. It does not need to be attacked to cause damage. It sees a failing migration, finds a working connection string, and "fixes" the wrong database.

Instructions do not solve this. "Never touch production" in a Markdown file is a request. A missing credential is a limit. ACCESS-002 covers which people hold production access. This item covers what their agents inherit from them.

## What good looks like

- Production credentials are absent from the agent's environment variables, files and shell profile.
- Cloud and cluster CLIs in that environment use a development account by default.
- The production database is not reachable from where the agent runs, or needs a separate step only a person can take.
- Agents in CI use a job with no production secrets and a token limited to the permissions the job needs.
- If agents need production facts, they get a read-only, narrow path such as a log viewer, a masked replica or a read-only error tracker token.

## How to verify

1. Ask where agents run: laptops, a container, CI, or a hosted service. Do the next steps inside each of those places, in a shell started the way the agent's shell starts.

2. List the names of sensitive environment variables. Names only.

   ```bash
   bash -c 'compgen -e' | grep -iE "key|token|secret|password|database|_url|dsn|credential"
   ```

3. Check which accounts the CLIs are logged in to.

   ```bash
   aws sts get-caller-identity 2>/dev/null
   aws configure list-profiles 2>/dev/null
   gcloud auth list 2>/dev/null
   az account show 2>/dev/null
   kubectl config get-contexts 2>/dev/null
   gh auth status 2>&1 | grep -iE "logged in|scopes"
   ```

   Ask which of these accounts and contexts are production. A profile that exists but is not the default still counts, because the agent can select it.

4. For a production cluster context, ask what the identity could do. These calls change nothing.

   ```bash
   kubectl --context "$PROD_CONTEXT" auth can-i delete deployments --all-namespaces
   kubectl --context "$PROD_CONTEXT" auth can-i get secrets --all-namespaces
   ```

5. Test the network path to the production database without logging in. Get permission first.

   ```bash
   nc -vz "$PROD_DB_HOST" "$PROD_DB_PORT"
   ```

6. Read any CI workflow that runs an agent. List the `secrets.` names it uses, its `permissions:` block and its `environment:`.

   ```bash
   grep -rnE "secrets\.|permissions:|environment:" .github/workflows/
   ```

## Evidence to capture

- Where agents run, and the identity each CLI reports there.
- The names of sensitive variables found, never the values.
- The production contexts and profiles that are present, and what they allow.
- Whether the production database port was reachable.
- For CI agents, the secrets and permissions available to the job.

## Verdict

- **Pass**: Every place agents run has no production credential, and no login there can change production or read its customer data.
- **Partial**: Production access is not in the default environment but can be reached by switching profile or context, or it is read-only and wider than it needs to be.
- **Fail**: An agent can write to the production database or cloud account, or read production customer data, with credentials already present.

## How to fix

Run agents in a dev container or VM that mounts the repo and nothing from your home directory. That removes cloud logins, SSH keys and shell history in one move.

Then make production access something you request. Use short-lived logins that expire within hours, a separate cloud account for production, and a database that only accepts connections from its private network. Give agents a development login and a local database with seed data.

For CI, give the agent job its own minimal secrets and an explicit `permissions:` block.

## Exceptions

- An operations agent that works on production by design is acceptable with its own identity, a narrow role, a full audit log and human approval for writes. Record who approved it.
- A read-only connection to non-personal metrics or logs is fine.

## Ask the human

- "Which of these profiles and contexts are production?"
- "When an engineer debugs production, do they do it on the same machine and login their agent uses?"

## References

- [Claude Code: choosing a sandbox environment](https://code.claude.com/docs/en/sandbox-environments)
- [Stripe: restricted keys for AI agents](https://docs.stripe.com/keys/restricted-api-keys)
