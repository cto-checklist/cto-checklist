---
id: AUTH-003
title: AI agents can verify the auth implementation
question: "Is your auth logic readable in the repo, or buried in a black box?"
summary: An agent with only the repo can explain how auth works, say which routes are public, and run a check that proves it, without help from a person.
severity: recommended
stage: foundation
scope: project
applies_when: [user-accounts]
automation: auto
evidence: [repo, runtime]
effort: m
group: Auth system
related: [AUTH-001, AUTH-002, AUTH-004, AUTH-006, GIT-013]
origin: rodric
source: voice-note-02
---

## Why it matters

Agents now write and review a lot of code. An agent that cannot see how auth works will still add an endpoint. It will guess, and the guess will look reasonable in review.

If the rules sit in a provider's dashboard, a compiled package or a proxy nobody mentioned, the repo gives no hint that they exist. The reviewing agent reports that all is well, because nothing it can read says otherwise.

## What good looks like

- The code that checks credentials and permissions is in the repo as readable source.
- Rules that live elsewhere (provider dashboard, API gateway, edge proxy) are described in the repo, or managed there as code.
- The agent context file (`AGENTS.md`, `CLAUDE.md`) points to the auth code and document.
- Every auth environment variable is named and explained in `.env.example`.
- One command runs the auth tests, and it works for an agent with no private access.

## How to verify

1. Check that the agent context file covers auth.

   ```bash
   git grep -niE "auth|session|login|permission" -- 'AGENTS.md' 'CLAUDE.md' '*/AGENTS.md' '*/CLAUDE.md' '.cursor/rules/*'
   ```

2. Look for auth settings that the example file does not explain.

   ```bash
   git grep -hoE "(process\.env\.|os\.environ\[?.?|os\.getenv\(.|ENV\[.|os\.Getenv\(.)[A-Z0-9_]*(AUTH|JWT|SESSION|OAUTH|SSO|CLERK)[A-Z0-9_]*" | sort -u
   grep -nE "AUTH|JWT|SESSION|OAUTH|SSO|CLERK" .env.example
   ```

3. Run the real test. Open a fresh agent session in a clean clone, with no other context. Ask these questions and require a file and line for each answer:

   - How does a request become a user?
   - Which routes are public, and where is that decided?
   - What stops a normal user from calling an admin route?
   - How long does a session last, and how is it revoked?
   - What command proves all of this?

4. Check every answer against your AUTH-001 trace. Wrong and confident is worse than "I cannot tell".

5. Have the agent run the command it named. It should pass without extra setup.

## Evidence to capture

- The five answers, each marked right, wrong or unknown.
- Auth rules that live outside the repo, and where.
- Undocumented auth environment variables, by name only.
- The test command and its result.

## Verdict

- **Pass**: The fresh agent answered all five correctly with file references, and the auth tests ran from a clean clone.
- **Partial**: The agent got the main flow right, but missed a named rule that lives outside the repo, or could not run the tests.
- **Fail**: The agent got the flow or the public routes wrong, or the deciding logic is not in the repo and nothing says so.

## How to fix

Start with whatever the agent got wrong. Those answers are your gap list.

- Add an "Auth" block to `AGENTS.md`: the entry file, the public route list, the test command, and a link to the auth document.
- Export provider settings into the repo. Terraform or the provider's config export is best. A dated description is acceptable.
- Replace clever indirection with plain calls. If a decorator resolves its policy from a string at runtime, make the policy an import.
- Give the tests a local mode with fake identities, so they need no real provider account.

Run the same five questions again. Keep them as a script so you can repeat the check after large changes.

## Exceptions

- A hosted provider's own internals do not need to be readable. The connection between it and your app does.

## Ask the human

- "The app trusts `[provider or proxy]` for `[rule]`. Where is that configured, and can I see it?"
- "Are there auth rules at the gateway or CDN that this repo does not mention?"
