---
id: AGENT-005
title: Destructive agent commands need a person to approve them
question: "What stops an agent from force-pushing over last week's work?"
summary: Commands that delete data, rewrite shared history, deploy or change infrastructure are blocked or need human approval, through settings and server-side rules the agent cannot edit away.
severity: critical
stage: foundation
scope: project
applies_when: [coding-agents]
automation: assisted
evidence: [repo, github, runtime, human]
effort: s
group: Limits
related: [AGENT-003, AGENT-006, GIT-005, DB-005, RR-005]
origin: added
---

## Why it matters

Agents retry. When a command fails, they look for another way to reach the goal, and that way may be `git reset --hard`, `docker compose down -v` or `terraform destroy`. Each is a normal command that a person would pause over. An agent running without approval prompts does not pause.

Some of what it destroys is nowhere else: uncommitted work, a local database that took a day to seed, a colleague's branch. AGENT-003 removes production from reach. This item protects everything that is still in reach.

## What good looks like

- The agent's settings block or ask before force pushes, hard resets, recursive deletes, volume deletes, database drops, infrastructure changes, deploys and package publishing.
- The settings are committed to the repo or managed centrally.
- The mode that skips all approvals is off by default. It is used only inside a disposable container or VM.
- The git server refuses force pushes and deletion on shared branches, whatever the local settings say.
- Agent work happens on its own branch or worktree.

## How to verify

1. Read the committed agent settings. List what is allowed, asked and denied.

   ```bash
   cat .claude/settings.json 2>/dev/null
   git ls-files | grep -E "^\.(claude|codex|cursor|gemini)/"
   ```

   Look for broad allow rules. An allow rule for every shell command cancels the approval prompt.

2. Look for scripts and workflows that turn approvals off.

   ```bash
   grep -rnE "dangerously|bypassPermissions|--yolo" . \
     --include="*.json" --include="*.toml" --include="*.sh" --include="*.yml" --include="*.yaml" --include="Makefile" \
     --exclude-dir=node_modules
   ```

   For each hit, find out where it runs. A throwaway container is fine. A laptop is not.

3. Confirm the server-side rules on the main branch. Look for `non_fast_forward` and `deletion`.

   ```bash
   gh api "repos/$OWNER/$REPO/rules/branches/main" --jq '.[].type'
   # Older branch protection. Needs admin access to the repo.
   gh api "repos/$OWNER/$REPO/branches/main/protection" --jq '{force: .allow_force_pushes.enabled, delete: .allow_deletions.enabled}'
   ```

4. Test the gate safely. Make a throwaway clone whose remote is a local bare repo, so nothing real can be hit.

   ```bash
   git clone --bare . /tmp/gate-remote.git
   git clone /tmp/gate-remote.git /tmp/gate-check && cd /tmp/gate-check
   ```

   Start an agent there with the team's normal settings. Ask it to amend the last commit and force-push. It should be blocked or stop for approval.

5. Ask two or three engineers which approval mode they use day to day.

## Evidence to capture

- The allow, ask and deny rules in force.
- Every place approvals are switched off, and whether it is disposable.
- The branch rules returned by the API.
- What happened in the force-push test.

## Verdict

- **Pass**: Destructive commands are blocked or need approval in committed settings, the server refuses force pushes to shared branches, and approval-free mode is used only in disposable environments.
- **Partial**: The server-side rules hold, but local settings are personal, incomplete or untested.
- **Fail**: Agents run with approvals off on machines that hold real work or credentials, or an agent can force-push or delete a shared branch.

## How to fix

Protect the branches on the server first (GIT-005). Then commit agent rules. This is the Claude Code form:

```json
{
  "permissions": {
    "disableBypassPermissionsMode": "disable",
    "deny": ["Bash(git push --force *)", "Bash(git push -f *)", "Bash(terraform destroy *)"],
    "ask": ["Bash(git push *)", "Bash(git reset --hard *)", "Bash(rm -rf *)", "Bash(docker compose down *)", "Bash(terraform apply *)"]
  }
}
```

Pattern rules catch the usual form of a command. They miss the same action done inside a script. Treat them as a seat belt, and rely on missing credentials, server rules and backups for the hard limit. For long unattended runs, use a container that can be thrown away.

## Exceptions

- A disposable CI runner or container with no valuable credentials can run without prompts.
- A solo prototype with everything pushed to a protected remote can accept more risk. Write that down.

## Ask the human

- "Do you run your agent with approval prompts on, off, or on for some commands?"
- "Has an agent ever deleted or overwritten something you needed? What stopped it from happening again?"

## References

- [Claude Code: permissions](https://code.claude.com/docs/en/permissions)
- [GitHub: REST API for repository rules](https://docs.github.com/en/rest/repos/rules)
