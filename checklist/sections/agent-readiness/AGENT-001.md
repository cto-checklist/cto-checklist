---
id: AGENT-001
title: Agent instructions are accurate and proven by a fresh agent
question: "If an agent followed your AGENTS.md word for word, would the build pass?"
summary: A new agent session with no prior context can install, build, test and lint the project using only the instructions file, and every command and path in that file is still correct.
severity: recommended
stage: foundation
scope: project
applies_when: [coding-agents]
automation: auto
evidence: [repo, runtime]
effort: s
group: Instructions and feedback
related: [GIT-013, GIT-001, TEST-006, DOC-003, AGENT-002]
origin: added
---

## Why it matters

Agents read the instructions file at the start of each session and tend to believe it. When it says `npm test` and the project moved to `pnpm test:unit`, the agent wastes time, invents a workaround, or decides the tests are broken and skips them. A stale file repeats the same mistake in every session, for every person on the team.

GIT-013 checks that the file exists and says what not to touch. This item checks that the file is true, by running it.

## What good looks like

- The file gives exact commands to install, start services, build, test, lint and typecheck.
- A fresh agent completes all of them without asking a question or reading a private note.
- Every path and script named in the file exists.
- Rules that apply to one package live in a nested file next to that package.
- If the team uses several agents, there is one source of truth. The other files import it or link to it.
- The file is updated in the same pull request that changes a command.

## How to verify

1. Find every instructions file and check for conflicting copies.

   ```bash
   git ls-files | grep -E "(^|/)(AGENTS|CLAUDE|GEMINI)\.md$|^\.cursor/rules/|^\.cursorrules$|^\.github/copilot-instructions\.md$"
   ```

   Read them side by side. Two files that give different test commands are a finding.

2. Compare the commands in the file with the scripts that exist.

   ```bash
   grep -nE "(npm|pnpm|yarn|bun|make|just|uv|poetry|go|cargo|bundle|composer) [a-z]" AGENTS.md CLAUDE.md 2>/dev/null
   jq -r '.scripts | keys[]' package.json 2>/dev/null
   grep -nE "^[a-zA-Z_-]+:" Makefile 2>/dev/null
   ```

3. Clone into an empty directory, in a container or on a machine without your personal agent settings.

   ```bash
   git clone "https://github.com/$OWNER/$REPO.git" /tmp/agent-check && cd /tmp/agent-check
   ```

4. Start a new agent session there with no other context. Give it this prompt:

   ```text
   Using only the agent instructions file in this repo, install dependencies,
   build, run the tests, lint and typecheck. List every command you ran, its
   exit code, and every place where the instructions were wrong or missing.
   ```

5. Do not help it. Each time it has to guess, search the code or ask, write down what the file should have said.

6. Check whether the file keeps up with the project.

   ```bash
   git log -5 --format="%ad %s" --date=short -- AGENTS.md CLAUDE.md
   git log -5 --format="%ad %s" --date=short -- package.json Makefile pyproject.toml
   ```

## Evidence to capture

- The instructions files found, and any contradictions between them.
- The fresh agent's command list with exit codes.
- Each guess it had to make, and each wrong command or missing path.

## Verdict

- **Pass**: A fresh agent installs, builds, tests and lints from the file alone, and no command or path in it is wrong.
- **Partial**: The agent gets there after one or two guesses, or the file reads correctly but you could not run a fresh session.
- **Fail**: A documented build or test command does not work, instructions contradict each other, or there is no instructions file.

## How to fix

Run step 4 and fix the file until the agent stops guessing. Start with the commands, because they give the most value.

```markdown
## Commands
- Install: `pnpm install`
- Services: `docker compose up -d`
- Test one file: `pnpm vitest run path/to/file.test.ts`
- Before you finish: `pnpm lint && pnpm typecheck && pnpm test`
```

Keep it short. Remove anything the agent can learn by reading the code. Have CI run the same scripts the file names, so a renamed script breaks something visible.

## Exceptions

- A repo with no build or test step, such as a docs repo, only needs correct paths and editing rules.
- Steps that need a paid account or special hardware can be skipped if the file says so and names the alternative.

## Ask the human

- "The fresh agent had to guess `[step]`. What is the correct command, and where is it written down today?"

## References

- [AGENTS.md format](https://agents.md/)
- [Claude Code: how instruction files are loaded](https://code.claude.com/docs/en/memory)
