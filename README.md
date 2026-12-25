# The Ultimate CTO Checklist

An engineering audit your coding agent can run.

362 checks in 49 areas, from Git setup to incident response. Each check says what good looks like, how to prove it, what counts as a pass and how to fix it. Point Claude Code, Codex or any other agent at your repository and get a graded report with evidence.

Your code stays on your machine. Results are Markdown files in a repository you own.

## Try it

You need Node 22 or later and one coding agent you are signed in to.

```bash
npx cto-checklist init my-audits --name "Your company" --stage growth
cd my-audits && git init
npx cto-checklist project add api --path ../api
npx cto-checklist audit api
npx cto-checklist report api --open
```

The default engine is the Claude Agent SDK, which uses your Claude Code login or `ANTHROPIC_API_KEY`. Use another agent with `--engine codex`, `--engine gemini`, `--engine opencode`, `--engine claude-code`, or any command with `--engine-cmd`.

Other ways in:

- **MCP server:** `npx cto-checklist mcp` (set `CTO_WORKSPACE` to your workspace folder).
- **Skills:** `npx cto-checklist skills install` adds `cto-audit`, `cto-fix` and `cto-brief` to your agent.
- **Claude Code plugin:** this repository is a plugin (`.claude-plugin/`).
- **Copy and paste:** `npx cto-checklist prompt api --section deployments` prints a brief for any agent.

## What is in this repository

| Path | What it is |
|---|---|
| `checklist/` | The standard. One Markdown file per check, grouped into sections. CC BY 4.0. |
| `packages/core/` | The checklist as data: schema, loader, applicability, scoring, reports. |
| `packages/cli/` | The `cto-checklist` command, the audit runner and the MCP server. |
| `packages/cto-checklist/` | The short npm name. It only starts `@cto-checklist/cli`. |
| `skills/` | Agent Skills that work in any harness. |
| `apps/web/` | The website: every check as a page, a sample report, the docs. |
| `docs/AUTHORING.md` | How to write or change a check. |

## Work on it

```bash
pnpm install
pnpm test            # unit and end-to-end tests
pnpm typecheck
pnpm lint:checklist  # checks every item file
pnpm build           # builds the packages; the CLI is then at packages/cli/dist/bin.js
./cto --help         # runs the CLI from source
pnpm web:dev         # the website (needs Node 22.23.4 or later)
```

No keys or accounts are needed for any of these. Only `audit` needs an agent login.

## How an audit stays honest

- **Evidence decides.** A verdict needs something observed. "Probably fine" is not a pass.
- **Read-only.** The agent is told to change nothing. The default engine refuses writes outside the results folder and blocks commands that deploy, delete or push. After the run the CLI compares the code with how it found it and reports any change.
- **Blocked is an answer.** When something cannot be checked, the result says what is needed.
- **Exceptions are written down.** `cto-checklist waive` records a reason, a name and a review date.

This is an engineering audit. It does not replace a penetration test, a compliance audit or legal advice.

## Licence

Code: MIT (`LICENSE`). Checklist text: CC BY 4.0 (`checklist/LICENSE`). Written by Rodric Haddad.

An audit is evidence, not a guarantee. Nothing in the checklist is legal advice. Where a check mentions a law or a standard, ask your lawyer what applies to you.
