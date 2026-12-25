---
id: DEBT-006
title: Code complexity is measured and its trend is known
question: "Which file is your most complex, and is it getting worse?"
summary: A tool measures code complexity in CI or on a schedule. The team can name its worst files, compare them with a few months ago, and new code cannot make them worse unnoticed.
severity: optional
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, runtime]
effort: s
group: Metrics
related: [ARCH-002, TEST-005, DEBT-001, DEBT-005]
origin: rodric
source: voice-note-20
---

## Why it matters

No one decides to write a function with 60 branches. It gets there one `if` at a time, and each change looks harmless in review. One day a small fix in it breaks something else, and nobody can say why.

Measuring shows you the complexity you have been closing your eyes to. Complex code that rarely changes can wait. Complex code that changes every week is where your bugs come from.

ARCH-002 checks that quality tools are set up. TEST-005 combines complexity with test coverage. This item checks the direction over time.

## What good looks like

- A complexity rule or tool runs in CI with a threshold, for example 15 per function.
- Existing offenders are listed. New ones fail the build or get flagged.
- You can compare today with six months ago.
- The team can name its worst files, and they are on the debt list.
- The threshold is not switched off with blanket ignore comments.

## How to verify

1. Look for a tool in config and CI.

   ```bash
   grep -rnE "complexity|max-depth|sonar|codeclimate|qlty|lizard|radon|gocyclo|cyclop|gocognit|CyclomaticComplexity" \
     .github .gitlab-ci.yml .eslintrc* eslint.config.* biome.json* pyproject.toml .golangci.y*ml .rubocop.yml sonar-project.properties 2>/dev/null
   ```

2. Measure it yourself. `lizard` reads most languages. This lists functions above 15.

   ```bash
   uvx lizard -C 15 -w -x "*/node_modules/*" -x "*/vendor/*" -x "*/dist/*" . | tee /tmp/complexity-now.txt | wc -l
   ```

   The project's own linter also works, for example `pnpm exec eslint . --rule 'complexity: ["warn", 15]'`.

3. Measure the code as it was six months ago, in a temporary folder outside the repo.

   ```bash
   OLD=$(mktemp -d)
   git archive "$(git rev-list -1 --before='6 months ago' HEAD)" | tar -x -C "$OLD"
   (cd "$OLD" && uvx lizard -C 15 -w -x "*/node_modules/*" -x "*/vendor/*" -x "*/dist/*" . | wc -l)
   ```

   Compare the two counts. Consider how much the codebase grew in between.

4. Find the files that are both complex and often changed. Compare the list from step 2 with this one.

   ```bash
   git log --since="12 months ago" --name-only --format= | sed '/^$/d' | sort | uniq -c | sort -rn | head -20
   ```

5. Count suppressed rules.

   ```bash
   git grep -nE "eslint-disable.*complexity|noqa: *C901|nolint:.*(cyclop|gocyclo|gocognit)|rubocop:disable.*Complexity" | wc -l
   ```

6. Ask an engineer to name the worst file before you show the results.

## Evidence to capture

- The tool and threshold, or "none".
- Functions over 15 today and six months ago.
- The five files that are both complex and often changed.
- The number of suppressed rules.

## Verdict

- **Pass**: Complexity is checked automatically with a threshold, the trend is visible, and the team knows its worst files.
- **Partial**: A rule exists but nobody follows the trend, or it only warns and the count is rising.
- **Fail**: Nothing measures complexity, or the threshold is routinely ignored or suppressed.

## How to fix

1. Turn on the rule in the linter you already have. Set the limit where most code passes today:

   ```js
   // eslint.config.js
   export default [{ rules: { complexity: ["error", 15] } }];
   ```

2. Record the current offenders as a baseline. The build then fails only for new ones. Recent ESLint versions support this with bulk suppressions.
3. Save the count each month, in a CI artifact or your warehouse.
4. Put the top three complex and busy files on the debt list (DEBT-001).
5. Write tests around a function before you split it (TEST-005).

## Exceptions

- Generated code, parsers and large lookup switches score high and are often fine. Exclude them by path with a comment that says why.

## Ask the human

- "Which file do you hope never to open again?"
