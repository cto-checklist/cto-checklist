---
id: ARCH-004
title: Module boundaries are enforced by a tool
question: "What stops your billing code from importing the admin UI?"
summary: The allowed dependencies between parts of the code are written as rules, CI fails when an import breaks one, and there are no circular dependencies.
severity: recommended
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, runtime]
effort: m
group: Design
related: [ARCH-001, ARCH-002, DEP-007, DOC-002]
origin: added
---

## Why it matters

The architecture diagram shows clean layers. The imports tell another story. Someone needed one helper from the admin folder, and now the public site ships admin code to every visitor. Nobody decided that. Autocomplete suggested it.

Rules in a document depend on every reviewer remembering them. AI agents add imports even faster, and take the shortest path. A tool that fails the build is the only version of the rule that lasts.

## What good looks like

- The main parts of the code and what each may import are defined in a config file.
- The check runs in CI and blocks the merge.
- Server-only code cannot be imported by browser code.
- Business rules do not import from the web layer or the UI.
- There are no import cycles, or the old ones are listed and the list only gets shorter.

## How to verify

1. Look for a tool.

   ```bash
   ls .dependency-cruiser.* .importlinter packwerk.yml deptrac.y* nx.json 2>/dev/null
   grep -rnE "dependency-cruiser|depcruise|eslint-plugin-boundaries|enforce-module-boundaries|no-restricted-imports|import/no-cycle|madge|import-linter|packwerk|deptrac|depguard|server-only" \
     --include="*.json" --include="*.js" --include="*.mjs" --include="*.toml" --include="*.y*ml" --include="*.ts" \
     --exclude-dir=node_modules . | head -20
   ```

2. Find cycles. For JavaScript and TypeScript:

   ```bash
   npx madge --circular --extensions ts,tsx,js,jsx $SOURCE_DIR
   ```

   If the project uses path aliases, pass its config with `--ts-config tsconfig.json`, or cycles will be missed. Go refuses package cycles by itself. For Python, use import-linter.

3. Read the rules and compare them with the documented architecture. Are the boundaries that matter covered?

4. Prove that the check works. On a throwaway branch, add an import that breaks a rule and run the check locally. It must fail. Delete the branch.

5. Confirm that it runs in CI on pull requests and is a required check.

6. If there is no tool, sample by hand. Pick the most sensitive boundary and search for imports across it.

   ```bash
   grep -rnE "from ['\"].*(server|admin|db)/" $CLIENT_DIR | head
   ```

## Evidence to capture

- The tool and the rules, in one line each.
- The number of cycles, and the largest one.
- The output of the deliberate violation.
- Imports that cross a boundary they should not.

## Verdict

- **Pass**: Rules cover the main boundaries, a deliberate violation fails in CI, and there are no untracked cycles.
- **Partial**: Rules exist but only warn, or no tool is in place and your samples found no violation.
- **Fail**: There is no enforcement and imports cross important boundaries, or cycles run through core code.

## How to fix

1. Write down three to five rules. More than that is hard to agree on.
2. For TypeScript, add dependency-cruiser. `npx depcruise --init` creates a starting config.

   ```js
   // .dependency-cruiser.js
   module.exports = {
     forbidden: [
       { name: "no-cycles", severity: "error", from: {}, to: { circular: true } },
       { name: "domain-stays-pure", severity: "error",
         from: { path: "^src/domain" }, to: { path: "^src/(web|ui)" } },
     ],
   };
   ```

3. Use the equivalent elsewhere: import-linter for Python, Packwerk for Rails, Deptrac for PHP, depguard for Go, or the module boundary rule in Nx.
4. Record today's violations as a baseline, and block new ones from the first day.
5. In Next.js, add `import "server-only"` to files that must never reach the browser.
6. Break a cycle by moving the shared part into a third module.

## Exceptions

- A small app with one team and a few dozen files can wait. The cycle check alone is a good start.
- Type-only imports across a boundary are usually harmless. Most tools can allow them.

## Ask the human

- "Which parts of the code should never know about each other?"

## References

- https://github.com/sverweij/dependency-cruiser
