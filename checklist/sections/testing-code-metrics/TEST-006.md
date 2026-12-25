---
id: TEST-006
title: Agents have skills to run tests, lint and fix the CRAP score
question: "Can an AI agent run your full test suite unassisted?"
summary: The repo gives coding agents working instructions or skills for running the tests, checking coverage, running the linter, and finding and fixing high CRAP scores.
severity: optional
stage: foundation
scope: project
applies_when: [coding-agents]
automation: auto
evidence: [repo, runtime]
effort: s
group: Agent skills
related: [TEST-001, TEST-005, GIT-013, DEP-005]
origin: rodric
source: voice-note-05
---

## Why it matters

An agent that cannot run the tests writes code and hopes. An agent that can run them fixes its own mistakes before you see them. The difference is often one missing line, such as "start the database first".

Without instructions, each agent works out the commands again in every session. Sometimes it guesses wrong, decides that the tests are broken and carries on without them.

## What good looks like

- `CLAUDE.md`, `AGENTS.md` or a skill gives the exact commands to run all tests, one test file, coverage and lint.
- It names what must be running first, and how to start it.
- There is a skill or a written procedure for improving the CRAP score: find the worst function, add tests, simplify, measure again.
- The commands work as written, with no prompts and no watch mode.
- Agents are told to run them before they say that they are done.

## How to verify

1. Find the instructions.

   ```bash
   ls CLAUDE.md AGENTS.md .github/copilot-instructions.md .cursor/rules 2>/dev/null
   find . -name "SKILL.md" -not -path "*/node_modules/*"
   grep -rniE "test|lint|coverage|crap|complexity" CLAUDE.md AGENTS.md .claude/skills .claude/commands .agents/skills 2>/dev/null | head -30
   ```

2. Fill in this table from what you find.

   | Task | Command given | Where |
   |---|---|---|
   | Run all tests | | |
   | Run one test file | | |
   | Coverage | | |
   | Lint and auto-fix | | |
   | CRAP or complexity | | |

3. Run each command exactly as written, from a clean clone. Do not use anything you know that the file does not say. Note every step you had to work out for yourself.

4. Check that each command finishes by itself. Vitest starts in watch mode in a terminal unless it is called as `vitest run`. An agent can wait on that forever.

5. If you can, start a fresh agent session and ask it only "run the tests and tell me the coverage". Watch where it gets stuck.

## Evidence to capture

- The completed table.
- The exit code of each command.
- Steps that were missing from the instructions.
- The result of the fresh agent session, if you ran one.

## Verdict

- **Pass**: Commands for tests, coverage and lint are written for agents and work as written, and a skill or procedure covers the CRAP score.
- **Partial**: Test and lint commands are there and work, but coverage or the CRAP score is not covered.
- **Fail**: There are no instructions for running the tests, or the ones that exist do not work.

## How to fix

Add a short block to the agent file first. It fixes most of the problem in ten minutes.

```markdown
## Checks
Start services first: `docker compose up -d db redis`
- All tests: `pnpm test`
- One file: `pnpm vitest run path/to/file.test.ts`
- Coverage: `pnpm test:coverage` (must stay above the threshold)
- Lint and fix: `pnpm lint --fix`

Run tests and lint before you say a task is done.
```

Then add a skill for the longer job, such as `.claude/skills/reduce-crap/SKILL.md`. Describe the loop: run the CRAP report, take the worst function, write tests for its current behavior, simplify it, run everything again, and stop after one function per pull request.

Run the commands in CI too, using the same scripts. Then the instructions cannot go stale without someone noticing.

## Exceptions

- If the standard command for the language does everything, such as `go test ./...`, one line is enough.

## Ask the human

- "Which agents does the team use? I want to check the file that each one reads."
- "What do you find yourself explaining to the agent again and again?"
