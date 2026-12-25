---
id: FLOW-002
title: PRs reviewed by AI agent + human
question: "Who caught the last bug before it hit production?"
summary: Each pull request is reviewed by an AI agent and by a person, and serious comments from either one get an answer before the merge.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [github, repo, human]
effort: s
group: Pull requests
related: [FLOW-001, FLOW-008, GIT-013, DB-003]
origin: rodric
source: voice-note-06
---

## Why it matters

People and agents miss different things. A tired reviewer skims file 14 of 20. An agent reads all of them and spots the missing null check. The agent does not know that the finance team exports this table every Friday. The person does.

Either one alone leaves a gap. With no agent, small bugs get through. With no person, nobody asks whether this change should exist at all.

## What good looks like

- An AI review happens on every pull request without anyone asking for it. Or reviewers run an agent themselves, and say so in the review.
- A person reviews too, and the person approves.
- Serious AI comments get a fix or a short reply saying why not.
- The AI reviewer knows the project's rules, through a context file or its own config.
- It is quiet enough that people still read it.

## How to verify

1. Look for a review bot in recent pull requests.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 15 --json number --jq '.[].number' | while read -r n; do
     echo "== #$n"
     gh api "repos/$OWNER/$REPO/pulls/$n/reviews" --jq '.[] | "\(.user.login) \(.user.type) \(.state)"'
     gh api "repos/$OWNER/$REPO/issues/$n/comments" --jq '.[] | "\(.user.login) \(.user.type) comment"'
   done | sort | uniq -c | sort -rn
   ```

   A `Bot` type marks an app. Deployment and coverage bots also show up here, so check what each one does.

2. Look for config or a workflow.

   ```bash
   ls .coderabbit.y*ml .github/copilot-instructions.md REVIEW.md greptile.json 2>/dev/null
   grep -rliE 'claude|codex|copilot|coderabbit|review' .github/workflows/ 2>/dev/null
   ```

3. Open five pull requests with AI comments. For each serious comment, check what happened next: a new commit, a reply, or nothing.

   ```bash
   gh api "repos/$OWNER/$REPO/pulls/$PR/comments" --jq '.[] | "\(.user.login) \(.path):\(.line // 0) \(.body[0:120])"'
   ```

4. Confirm that a person took part in the same five, beyond an instant approval. Compare the time the pull request opened, the time of approval and the size of the change.

5. If you find no bot, ask. Many reviewers use an agent on their own machine, and that leaves no trace on GitHub.

## Evidence to capture

- The AI reviewer and how it runs.
- Out of the sample: how many had an AI review, a human review, or both.
- Out of the serious AI comments: how many were answered.
- One example where the AI review caught something real.

## Verdict

- **Pass**: Nearly every sampled pull request had both an AI and a human review, and serious comments were answered.
- **Partial**: Both exist, but the AI covers only some pull requests, its comments are mostly ignored, or its use is a habit you could only confirm by asking.
- **Fail**: There is no AI review, or AI review has replaced the person.

## How to fix

Install one review tool on the repo. Claude Code, GitHub Copilot, CodeRabbit or an equivalent all work. Run it on every pull request.

Then tune it for two weeks. Give it the project's rules. Tell it to report bugs, security problems and broken conventions, and to skip style. The linter does style. If people ignore it, it talks too much.

Keep the human approval as the one that counts. In the branch rules, the required approval must come from a person.

## Exceptions

- Contracts or laws may forbid sending code to an outside model. Use a self-hosted one, or waive the AI part in writing.
- Small bot updates with passing tests do not need both reviews.

## Ask the human

- "I found no AI reviewer on GitHub. Do reviewers use an agent on their own machine?"
- "When did a review last stop a real bug, and who found it?"
