# Working in this repository

This is The Ultimate CTO Checklist: a standard of engineering checks, plus the tools that let a coding agent audit a codebase against it.

## Layout

- `checklist/sections/<slug>/<ID>.md`: one check per file. `checklist/checklist.yaml` lists the sections.
- `packages/core`: schema, loader, planning, scoring, reports. No I/O beyond reading files.
- `packages/cli`: the `cto-checklist` command, audit engines, MCP server.
- `apps/web`: the Astro website. It reads `checklist/` at build time.
- `skills/`: Agent Skills shipped with the CLI.

## Commands

```bash
pnpm install
pnpm test             # vitest, about 15 seconds
pnpm typecheck
pnpm lint:checklist   # must print 0 errors after any change under checklist/
pnpm build
./cto <command>       # the CLI from source
```

The website needs Node 22.23.4 or later: `pnpm web:build`.

## Rules

- Read `docs/AUTHORING.md` before you add or change a check. Item ids are permanent. Never renumber or reuse one.
- Writing for users is plain English: one idea per sentence, short words, no em dashes, no coined terms.
- The website is light mode only. Do not add dark mode styles.
- New checks you invent get `origin: proposed` and `status: proposed`.
- Never put a real company name, person or secret in checklist text, sample data or tests. The author credit is "Rodric Haddad".
- An audit is read-only. Do not weaken the guards in `packages/cli/src/engines.ts` or the check in `packages/cli/src/integrity.ts`.
- Do not publish to npm, push, deploy or make the repository public unless the owner asks.

## Done means

`pnpm test`, `pnpm typecheck` and `pnpm lint:checklist` all pass, and you ran the thing you changed.
