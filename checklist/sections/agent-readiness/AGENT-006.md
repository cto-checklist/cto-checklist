---
id: AGENT-006
title: AI-authored changes pass the same review and CI as human ones
question: "Who read the last 500 lines your agent merged?"
summary: Every agent-written change reaches the main branch through a pull request with passing CI and approval from a human who understands it, with no bypass for bots or agents.
severity: critical
stage: foundation
scope: project
applies_when: [coding-agents]
automation: assisted
evidence: [github, ci, repo, human]
effort: s
group: Review
related: [AGENT-005, AGENT-007, FLOW-001, FLOW-002, GIT-005, TEST-003]
origin: added
---

## Why it matters

Agent code looks tidy, compiles and comes with a confident summary. That makes it easy to approve without reading. The mistakes hide in places a quick look misses: a removed permission check, a test edited to match a bug, an error swallowed to turn CI green.

Volume makes it worse. One engineer with agents can open more pull requests in a day than the team can read. If the answer is a bot with bypass rights, unread code goes straight to customers.

FLOW-001 covers the branch workflow for everyone. This item checks that agents did not become the exception to it.

## What good looks like

- Agents and bots cannot push to the main branch and are not on any bypass list.
- The same required checks run on agent pull requests as on all others.
- A human approves each change. An agent approval does not count towards the required number.
- The person who prompted the agent owns the change and can explain it.
- Pull requests stay small enough to read.
- Edits to tests, CI config and agent settings get extra attention, for example through CODEOWNERS.

## How to verify

1. Read the rules on the main branch. You want `pull_request` and `required_status_checks`.

   ```bash
   gh api "repos/$OWNER/$REPO/rules/branches/main" \
     --jq '.[] | {type, ruleset_id, approvals: .parameters.required_approving_review_count}'
   ```

2. Check who can bypass them. The bypass list is only returned to people with write access to the ruleset.

   ```bash
   gh api "repos/$OWNER/$REPO/rulesets/$RULESET_ID" --jq '.bypass_actors'
   ```

3. Find recent agent-written commits. Many agents add a co-author line.

   ```bash
   git log origin/main --since="60 days ago" --format="%h %an %s" -i -E \
     --grep="co-authored-by:.*(claude|copilot|cursor|codex|gemini|devin)"
   ```

   Not every tool leaves a trace. Ask which ones do not.

4. List merged pull requests with no approval.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 50 --json number,title,author,mergedBy,reviews \
     --jq '.[] | select([.reviews[] | select(.state == "APPROVED")] | length == 0) | "\(.number) \(.author.login) \(.title)"'
   ```

   For the approved ones, check that the approver is a person and not a bot account.

5. Pick five agent-written pull requests. For each, look at the size, the time between opening and approval, and whether CI passed on the merged commit. A 900-line change approved in one minute was not read.

6. In the same five, look at test changes. Flag any deleted test, new `skip`, or assertion changed to match new output without an explanation.

   ```bash
   gh pr diff "$PR" -R "$OWNER/$REPO" | grep -nE "^[-+].*(\.skip|\.only|xit\(|@pytest.mark.skip|t\.Skip|expect\(|assert)"
   ```

## Evidence to capture

- The rules on the main branch and the bypass list.
- The number of agent-written changes found, and how many had human approval and passing CI.
- Size and review time for the five sampled pull requests.
- Any weakened tests that nobody explained.

## Verdict

- **Pass**: Rules require a pull request, passing CI and human approval, no agent or bot can bypass them, and all five samples followed them.
- **Partial**: The samples were reviewed, but the rules do not enforce it, or some approvals were far too fast for their size.
- **Fail**: Agent-written code reached the main branch without human approval or with failing CI, or an agent identity can bypass the rules.

## How to fix

Turn on a ruleset for the main branch: require a pull request, at least one approval and the CI checks. Remove bots from the bypass list. Give agents their own identity or a contributor token, so their pull requests need someone else's approval.

Then set a size limit people can live with, such as 400 changed lines without a reason. Add CODEOWNERS entries for `.github/`, agent settings, auth and billing code.

## Exceptions

- Automatic merges of patch-level dependency updates are fine when CI is strong and the rule is written down (DEP-002).
- A solo founder has nobody to approve. Passing CI plus a deliberate read of the diff is the minimum. Mark it partial and revisit at the first hire.

## Ask the human

- "Which agents or bots can merge or push to the main branch today?"
- "Pick a recent agent-written change. Can the person who merged it explain why it works?"

## References

- [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
