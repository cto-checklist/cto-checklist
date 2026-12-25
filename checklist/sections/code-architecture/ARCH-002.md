---
id: ARCH-002
title: Complexity and duplication are measured and visible
question: "How much duplication is hiding in your codebase?"
summary: Tools report code complexity and duplication on every change, the team can see the numbers, and a limit stops new code from making them worse.
severity: recommended
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, runtime]
effort: s
group: Measurement
related: [ARCH-001, TEST-005, DEBT-006, DEP-005]
origin: rodric
source: voice-note-20
---

## Why it matters

Ask three engineers if the code is healthy and you get three moods. You need a number. With one you can see that the billing folder got twice as complex this year, and decide to deal with it. Without one, you are closing your eyes to it.

Duplication is the quieter problem. The same discount rule gets copied into four places. Someone fixes a bug in three of them. The fourth gives customers the wrong price for months. AI agents write fast and copy freely, so this now grows quicker than it used to.

## What good looks like

- A tool measures complexity per function, and another or the same one finds duplicated code.
- Both run in CI on each pull request.
- Anyone on the team can see the current numbers and the trend.
- New code over the limit fails the check. Old code is recorded as a baseline.
- Someone acts on the results. The CRAP score (TEST-005) can be part of this, since it combines complexity with test coverage.

## How to verify

1. Look for existing tools.

   ```bash
   grep -rnE "sonar|codeclimate|qlty|codacy|jscpd|lizard|radon|xenon|gocyclo|gocognit|dupl|rubocop|phpmd|complexity|max-depth|max-lines" \
     package.json pyproject.toml Makefile .golangci.y* .rubocop.yml phpmd.xml biome.json* .eslintrc* eslint.config.* .github/workflows 2>/dev/null
   ```

2. If a tool exists, run it as CI does and read the result. Check the limit. A limit of 100 stops nothing.

3. Measure complexity yourself. Lizard supports most languages.

   ```bash
   pipx run lizard -C 15 -w $SOURCE_DIR
   ```

   This lists the functions with a cyclomatic complexity over 15. Count them, and note the worst five.

4. Measure duplication.

   ```bash
   npx jscpd --min-tokens 50 --reporters console --ignore "**/node_modules/**,**/dist/**,**/*.test.*" $SOURCE_DIR
   ```

   Note the total percentage. Open the three largest copies and check whether they hold business rules.

5. Confirm that CI enforces it. Find a recent pull request where the check ran. Look for `continue-on-error` or `|| true` beside the step.

6. Ask for one example of a change made because of these numbers.

## Evidence to capture

- Tools and limits found.
- Number of functions over 15, and the worst five with file and line.
- Duplication percentage and the three largest copies.
- Whether CI blocks or only reports.

## Verdict

- **Pass**: Complexity and duplication are both measured in CI, results are visible, new code is held to a limit, and the team can show it acted on a finding.
- **Partial**: Only one of the two is measured, or both are reported and nothing is enforced or acted on.
- **Fail**: Neither is measured, or warnings are ignored as a matter of habit.

## How to fix

Start with what your linter already has. No new service is needed.

```js
// eslint.config.js
rules: {
  complexity: ["error", 15],
  "max-depth": ["error", 4],
  "max-lines-per-function": ["warn", 100],
}
```

Python has the `C901` rule in Ruff. Go has `gocyclo` and `dupl` in golangci-lint. RuboCop has its Metrics rules.

Add jscpd to CI with a threshold just above today's percentage, then lower it over time. For existing complex functions, record a baseline and forbid new ones, so the team is not blocked on day one. ESLint can do this with its bulk suppressions feature.

Pick SonarQube or an equivalent when you want history and dashboards over many repos.

## Exceptions

- Generated code, migrations and test fixtures should be left out of both numbers.
- A parser or state machine can be complex for good reason. Allow it by name, with a comment.
- Two similar pieces of code are not always duplication. If they change for different reasons, leave them apart.

## Ask the human

- "Where would I see whether the code is healthier than six months ago?"
- "When did a quality number last change what you worked on?"

## References

- https://github.com/kucherenko/jscpd
- https://github.com/terryyin/lizard
