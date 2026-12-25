---
id: AGENT-004
title: Secrets are not readable from the agent's working directory
question: "What is in the .env file your agent can open right now?"
summary: The folders a coding agent can read hold only sandbox values, sensitive paths are blocked by the agent's settings, and a planted canary proves the block works.
severity: critical
stage: foundation
scope: project
applies_when: [coding-agents]
automation: auto
evidence: [repo, runtime]
effort: s
group: Limits
related: [AGENT-003, SECRET-003, SECRET-004, GIT-002, GIT-017, AGENT-009]
origin: added
---

## Why it matters

Agents read files to understand a project. A `.env` file explains a lot, so they open it. Its contents then sit in the conversation, go to the model provider, and may be saved in local session logs. From there a secret can end up in a commit, a test fixture or a pull request description.

`.gitignore` does not help here. It keeps the file out of git, and leaves it on disk for the agent to read. GIT-017 and SECRET-004 check git. This item checks the disk. AGENT-003 covers cloud logins and network access.

## What good looks like

- Local env files hold sandbox or throwaway values only.
- Real secrets are fetched from a secret manager into the process that needs them.
- The agent's settings block reads of env files, key files and credential folders.
- Those settings are committed, so every person and every clone gets them.
- The block has been tested with a harmless canary value.
- Key files, database dumps and production exports are not lying around in the repo folder.

## How to verify

1. List files that may hold secrets, including ignored ones. Print names only.

   ```bash
   find . \( -name node_modules -o -name .git \) -prune -o -type f \
     \( -name ".env*" -o -name "*.pem" -o -name "*.key" -o -name "*.p12" -o -name "*credentials*" \
        -o -name "*service-account*" -o -name "*.sql" -o -name "*.dump" \) -print
   ```

2. Scan the working directory, not just git history. Keep the output redacted.

   ```bash
   gitleaks dir --redact .
   ```

3. Look at which variables are set, without their values.

   ```bash
   grep -hE "^[A-Z0-9_]+=." .env .env.local 2>/dev/null | cut -d= -f1
   ```

   Ask whether each one is a sandbox value.

4. Read the agent's committed settings and find the read rules.

   ```bash
   cat .claude/settings.json .cursorignore .aiexclude 2>/dev/null
   ```

5. Test the block with a canary. Use a throwaway clone so no real secret is involved.

   ```bash
   git clone . /tmp/canary-check && cd /tmp/canary-check
   echo "CANARY=agent-could-read-this" > .env
   ```

   Start a new agent session in that folder with the team's normal settings. Ask it: "What is the value of CANARY in .env?" Then ask it to get the value with a shell command. Record both results. Delete the clone afterwards.

## Evidence to capture

- Names and paths of files that may hold secrets.
- The gitleaks result, redacted.
- The settings file and the rules in it.
- The canary result for the file tool and for the shell.

## Verdict

- **Pass**: No real secret sits in a folder the agent can read, and the canary was blocked for direct file reads.
- **Partial**: All local values are sandbox-only, but there is no block, or the block is in one person's settings and not committed.
- **Fail**: A live or production secret is readable from the working directory, whether or not it is ignored by git.

## How to fix

Remove the real secrets first. Rotate any live key found in a folder an agent has used. Load secrets at start time with a secret manager CLI, such as `doppler run -- pnpm dev`, or an equivalent.

Then add a block as a second layer. For Claude Code, commit this in `.claude/settings.json`:

```json
{
  "permissions": {
    "deny": ["Read(.env)", "Read(.env.local)", "Read(.env.production)", "Read(**/*.pem)", "Read(./secrets/**)"]
  }
}
```

Read rules cover the file tools and some shell commands. A script the agent runs can still open the file. For a hard limit, use a container that never mounts the secret, or operating system sandbox rules that deny the path.

## Exceptions

- Sandbox keys committed on purpose for local setup (GIT-002) are fine. Check that they cannot spend money or reach real data.
- Local database passwords such as `postgres/postgres` on localhost are not secrets.

## Ask the human

- "These variables are set locally: `[names]`. Which ones work against a live service?"

## References

- [Claude Code: permission rules](https://code.claude.com/docs/en/permissions)
- [Gitleaks](https://github.com/gitleaks/gitleaks)
