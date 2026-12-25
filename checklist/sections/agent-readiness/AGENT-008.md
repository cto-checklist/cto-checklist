---
id: AGENT-008
title: MCP servers and agent tools are inventoried and reviewed
question: "Which strangers' code is running inside your engineers' agents?"
summary: Every MCP server, plugin, skill and hook used by coding agents is on a list with an owner, a pinned source and known permissions, and new ones are reviewed like a dependency.
severity: recommended
stage: growth
scope: [org, project]
applies_when: [coding-agents]
automation: assisted
evidence: [repo, runtime, human]
effort: s
group: Outside input
related: [AGENT-003, AGENT-009, DEP-001, ACCESS-001]
origin: added
---

## Why it matters

A local MCP server is a program that runs with your engineer's permissions. A remote one receives whatever the agent sends it. Both feed text back to the agent, and the agent acts on it. Yet people add them by pasting one line from a README, often in a form that downloads the newest version at every start.

If a package like that is taken over, the attacker's code runs on every engineer's laptop the next morning. Nobody will know which machines are affected, because nobody has a list.

## What good looks like

- A short list exists: tool name, source, version, what it can reach, who approved it.
- Shared servers are configured in the repo, so changes to them are reviewed.
- Local servers are pinned to an exact version. They do not run `@latest` or an unpinned package.
- Each server's token has the narrowest scope that works, read-only where possible.
- Hooks, plugins and skills are on the list too, since they can run commands or steer the agent.
- Tokens are not written into committed config files.
- Unused servers are removed.

## How to verify

1. Find what the repo configures.

   ```bash
   git ls-files | grep -E "(^|/)\.?mcp\.json$|^\.(claude|cursor|codex|gemini|vscode)/"
   ```

   Read each file for servers, hooks and plugins. Check for literal tokens. Report that one exists, never its value.

2. See what is configured on a real engineer's machine, with their agreement. This also shows personal servers. Listing can start local servers for a health check, so run it only where they already run.

   ```bash
   claude mcp list    # Claude Code
   ```

   Other agents have their own command or settings page. Do it for two or three people.

3. Look for unpinned launch commands. A package name with no exact version means "whatever is newest today".

   ```bash
   git grep -nE "npx|bunx|uvx|pipx|docker run|@latest" -- "*mcp*.json" ".claude" ".cursor" ".vscode"
   ```

4. For each server, answer four questions. Who publishes it? What can its token do? Does it return text written by outsiders? Can it send data out?

5. Compare what you found with the approved list. Anything not on the list is a finding.

6. Ask how the newest one was added, and who looked at it.

## Evidence to capture

- The full inventory with source, version and access level.
- Servers found on machines but not on the list.
- Launch commands with no pinned version.
- Tokens with more access than the tool needs.

## Verdict

- **Pass**: A current list matches what is in use, versions are pinned, tokens are narrow, and the newest addition was reviewed.
- **Partial**: The list exists but misses some tools, or versions or scopes are loose on low-risk servers.
- **Fail**: Nobody can say what is installed, an unreviewed third-party server runs with write access to important systems, or a token sits in a committed config file.

## How to fix

Collect the list in one afternoon by asking each engineer to paste theirs. Delete what nobody uses. Pin the rest:

```json
{
  "mcpServers": {
    "issues": {
      "command": "npx",
      "args": ["-y", "@example/issues-mcp@1.4.2"],
      "env": { "ISSUES_TOKEN": "${ISSUES_READONLY_TOKEN}" }
    }
  }
}
```

Prefer servers published by the vendor whose product they connect to. Add new ones through a pull request. Larger teams should use the agent's managed settings to allow only approved servers.

## Exceptions

- Servers written in-house and stored in the same repo go through normal code review. They need a line on the list and nothing more.
- A team of two can keep the list as a section in the agent instructions file.

## Ask the human

- "Which MCP servers, plugins or skills do you use that are not in this repo?"
- "Which of them can write to something customers would notice?"

## References

- [MCP: security best practices](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices)
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp)
