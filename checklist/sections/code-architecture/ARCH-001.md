---
id: ARCH-001
title: Code follows SOLID principles and is audited for it regularly
question: "When did you last audit for god classes?"
summary: Design rules based on SOLID are written down, checked on every pull request, and audited across the whole codebase at least once a quarter, with no serious violations in critical code.
severity: recommended
stage: growth
scope: project
applies_when: []
automation: assisted
evidence: [repo, ci, github, human]
effort: l
group: Design
related: [ARCH-002, ARCH-004, FLOW-002, GIT-013, TEST-005]
origin: rodric
source: voice-note-19
---

## Why it matters

Every codebase has one file that everybody fears. It started as `OrderService`. Now it takes payments, sends email, builds PDFs and has 3,000 lines. Each change there breaks something unrelated, so changes get slower and people work around it, which makes it larger.

No single pull request creates that file. Each one adds twenty reasonable lines. Review looks at the change, not at the whole, so only a regular audit catches the slow growth. An agent can read the entire codebase in minutes, so there is no longer a good reason to skip it.

## What good looks like

- The design rules are short and written in the repo, where agents read them (`CLAUDE.md`, `AGENTS.md` or an architecture document).
- Pull request review, by a person or an agent, checks those rules.
- The whole codebase is audited at least once a quarter, and the result is kept.
- Findings become tickets, and some of them get fixed.
- Critical code (payments, auth, core business rules) has no serious violation.

## How to verify

1. Find the rules.

   ```bash
   ls CLAUDE.md AGENTS.md CONTRIBUTING.md 2>/dev/null
   grep -rliE "SOLID|single responsibility|dependency inversion|architecture decision" --include="*.md" --exclude-dir=node_modules . | head
   ```

2. Find the largest files. Size is a hint, not a verdict.

   ```bash
   git ls-files | grep -E "\.(ts|tsx|js|jsx|py|go|rb|php|java|cs)$" | grep -vE "(\.d\.ts|generated|migrations/|\.min\.)" \
     | tr '\n' '\0' | xargs -0 wc -l | grep -v " total$" | sort -rn | head -20
   ```

3. Find the files that change most. Big and often changed is where the pain is.

   ```bash
   git log --since="6 months ago" --name-only --format= | grep -v '^$' | sort | uniq -c | sort -rn | head -20
   ```

4. Read the five files that rank high in both lists, plus the payment and auth code. Judge each against the five principles. Quote lines, not impressions.

   | Principle | Look for |
   |---|---|
   | Single responsibility | one class that changes for several unrelated reasons |
   | Open-closed | a `switch` on type that is edited for every new case |
   | Liskov substitution | a subclass that throws "not supported" |
   | Interface segregation | callers that depend on methods they never use |
   | Dependency inversion | business rules that create their own database or HTTP client |

5. Ask for the last audit and what came of it. Look for closed tickets.

6. Check that review really covers design. Read the comments on ten recent merged pull requests.

   ```bash
   gh pr list --state merged --limit 10 --json number,title,reviews,comments
   ```

## Evidence to capture

- Where the rules are.
- The five files reviewed, with violations as file and line.
- The date of the last audit, and how many findings were fixed.
- One example of a design comment in a pull request.

## Verdict

- **Pass**: Rules are written, an audit was done in the last three months with some findings fixed, and critical code has no serious violation.
- **Partial**: The code is in good shape but nothing is written or scheduled. Also partial when audits happen and findings are never fixed.
- **Fail**: Critical code has a serious violation that nobody tracks, or there are neither rules nor audits.

## How to fix

1. Add ten lines of rules to `CLAUDE.md` or `AGENTS.md`. Use your own words and your own examples.

   ```markdown
   ## Design rules
   - One reason to change per module. If you need "and" to describe it, split it.
   - Business rules never import the database client or HTTP client. Pass them in.
   - Add a new case by adding a file, not by growing a switch.
   ```

2. Tell your AI reviewer to check them on every pull request (FLOW-002).
3. Schedule a quarterly agent audit with steps 2 to 4 above. Save the report in the repo.
4. Split the worst file first. Write tests around it, then move out one responsibility per pull request. Do not rewrite it in one go.

## Exceptions

- Functional and Go codebases have few classes. The same ideas apply to modules and packages.
- A prototype with a known end date can skip this. Write the date down.
- Do not add interfaces with a single implementation just to satisfy the letter of SOLID.

## Ask the human

- "Which file does the team avoid touching, and why?"
- "When was the last time someone reviewed the design as a whole?"
