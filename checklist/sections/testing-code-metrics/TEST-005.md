---
id: TEST-005
title: CRAP score is measured and held to a baseline
question: "Which file would you least want to touch right now?"
summary: A tool combines complexity and test coverage into a CRAP score for each function. The project has an agreed baseline, and the scores do not get worse.
severity: recommended
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [repo, runtime, ci]
effort: m
group: Code metrics
related: [TEST-001, TEST-006, ARCH-002, DEBT-006]
origin: rodric
source: voice-note-05
---

## Why it matters

Every codebase has a function that everyone is afraid of. It has forty branches and no tests, and it calculates invoices. CRAP, short for Change Risk Anti-Patterns, puts a number on that fear. It is high when code is complicated and untested at the same time.

The formula for one function is `complexity² × (1 − coverage)³ + complexity`. A function with complexity 10 scores 110 with no tests and 10 with full coverage. So there are two ways to bring it down: write tests or simplify.

The number is useful as a baseline. You want to know which functions are worst, and whether the list is growing.

## What good looks like

- One command prints the CRAP score per function, worst first.
- The project has a baseline: a maximum per function, and the number of functions above it today.
- 30 is the usual line. Above that, a function is risky to change.
- CI or a regular report shows when a change adds a function above the line.
- The worst functions are known and have a plan.

## How to verify

1. Look for a tool and a baseline.

   ```bash
   grep -rniE "crap|cyclomatic|complexity|lizard|radon|gocyclo|sonar" \
     package.json composer.json pyproject.toml .eslintrc* eslint.config.* phpunit.xml* .rubocop.yml .golangci.y* .github CLAUDE.md AGENTS.md docs 2>/dev/null
   ```

2. Get complexity per function. [Lizard](https://github.com/terryyin/lizard) reads most languages and installs nothing in the project.

   ```bash
   pipx run lizard -C 10 "$SRC_DIR"                          # any language
   npx eslint --rule '{"complexity": ["warn", 10]}' "$SRC_DIR"   # if ESLint is set up
   radon cc -s -n C "$SRC_DIR"                               # Python
   gocyclo -over 10 .                                        # Go
   ```

3. Get coverage from the TEST-001 run. PHPUnit already combines the two: its HTML coverage report shows CRAP for each method.

4. If nothing in the project calculates CRAP, do it yourself for the ten most complex functions. Take the coverage of each function's lines and apply the formula.

5. Compare with the baseline. If there is none, your ten numbers are the first draft of one.

6. Check the trend. Compare the list with the code from six months ago, using a separate worktree at that commit.

## Evidence to capture

- The tool and command, or "none".
- The baseline and where it is written.
- The ten worst functions, with file, complexity, coverage and CRAP score.
- The number of functions above 30.
- Whether anything checks new code against the baseline.

## Verdict

- **Pass**: CRAP is calculated by a repeatable command, a baseline is written down, and current scores meet it.
- **Partial**: Complexity and coverage are both measured but never combined, or scores exist with no baseline.
- **Fail**: Nothing measures complexity, or the baseline exists and scores are well past it with no plan.

## How to fix

1. Add a script that joins the complexity report with the coverage report and prints the worst functions. An agent can write it in one sitting. PHP projects get it from PHPUnit.
2. Write down today's numbers as the baseline: "Limit 30. Fourteen functions are above it."
3. Fail CI when that count goes up. Do not demand that it goes to zero.
4. Turn on a complexity rule in the linter, so new code stays simple.

   ```json
   { "rules": { "complexity": ["error", 15] } }
   ```

5. Work on the worst function that also changes often. Write tests that pin its current behavior, then split it up.

## Exceptions

- Generated code and parsers can be complex for good reasons. Exclude them by name.
- A tool such as SonarQube that reports complexity and coverage per function with a limit is an equivalent.

## Ask the human

- "Which part of the code does everyone avoid? I want to compare that with the scores."
- "Is `[function]` with a score of `[number]` still being changed regularly?"
