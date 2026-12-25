---
id: AGENT-007
title: AI code review is proven to catch real bugs
question: "If you planted a bug in a pull request, would your AI reviewer notice?"
summary: The AI reviewer runs on every pull request, knows the project's own rules, catches a deliberately planted bug, and gets its findings fixed or answered before merge.
severity: recommended
stage: growth
scope: project
applies_when: [coding-agents]
automation: assisted
evidence: [github, repo, ci, human]
effort: s
group: Review
related: [FLOW-002, AGENT-006, DB-003]
origin: added
---

## Why it matters

An AI reviewer reads every line of every pull request, including the ones that arrive on Friday evening. That is useful when agents write more code than people can read closely. It stops being useful when it posts fifteen style comments per change, because everyone learns to scroll past them. The one real finding goes past too.

FLOW-002 checks that both an AI and a human review pull requests. This item checks that the AI half does its job. Teams often install a reviewer once and never test it.

## What good looks like

- The reviewer runs automatically on every pull request, including ones written by agents.
- It starts with fresh context. The session that wrote the code does not count as its reviewer.
- It has project rules to follow, such as "every query filters by tenant".
- It catches a planted bug of a kind the team cares about.
- Each serious finding is fixed or gets a reply before merge.
- Its approval never replaces the human one.
- A failed or skipped review is visible on the pull request.

## How to verify

1. Find the reviewer. Look in the workflows, the installed apps and the branch rules.

   ```bash
   grep -rniE "review" .github/workflows/ | head -20
   ls .coderabbit.yaml .github/copilot-instructions.md REVIEW.md 2>/dev/null
   gh api "repos/$OWNER/$REPO/rules/branches/main" --jq '.[].type'
   ```

2. Measure coverage. Count recent pull requests by reviewer.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 50 --json number,reviews \
     --jq '.[] | "\(.number): \([.reviews[].author.login] | unique | join(", "))"'
   ```

   Some tools post comments or check runs and not reviews. If the list looks empty, open one pull request and see how the tool reports.

3. Read the findings on ten recent pull requests. Sort each into "real problem", "matter of taste" or "wrong". Note whether real problems were fixed.

   ```bash
   gh api "repos/$OWNER/$REPO/pulls/$PR/comments" --paginate --jq '.[] | "\(.user.login) \(.path):\(.line) \(.body[0:160])"'
   ```

4. Plant a bug. Get permission, because this step opens a real pull request. Open a draft or a clearly labelled test pull request with one realistic mistake, such as a query missing its tenant filter or a missing `await` on a write. Do not hint at it in the description. See whether the reviewer flags it. Close the pull request without merging and delete the branch.

5. If you cannot open a pull request, run the same review tool locally on a branch with the planted bug.

## Evidence to capture

- The reviewer's name, how it is triggered and where its rules live.
- Coverage: how many of the last 50 pull requests it reviewed.
- The count of real, taste and wrong findings in the sample, and how many real ones were fixed.
- The planted bug and whether it was caught.

## Verdict

- **Pass**: It reviews every pull request, caught the planted bug, and the real findings in the sample were fixed or answered.
- **Partial**: It runs, but misses some pull requests, has no project rules, was never tested with a planted bug, or is mostly noise.
- **Fail**: There is no AI review step, its serious findings are routinely ignored, or its approval is accepted in place of a human one.

## How to fix

Pick one reviewer and wire it to every pull request. Give it a short rules file built from your last ten production bugs. Tell it to report only problems that would cause wrong behaviour, and leave formatting to the linter.

```markdown
Report only: missing tenant or permission checks, unhandled failures on money
paths, unsafe migrations, and tests weakened to pass.
Do not report: style, naming, or anything the linter covers.
```

Repeat the planted bug test after you change the tool, its model or its rules.

## Exceptions

- Contracts that forbid sending code to an outside model may rule this out. A self-hosted model or stronger human review are both acceptable. Record the choice.
- Generated files and lockfiles can be excluded.

## Ask the human

- "When did the AI reviewer last stop a real bug? Can you show me the pull request?"
- "Do people read its comments, or scroll past them?"
