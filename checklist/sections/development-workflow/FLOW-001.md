---
id: FLOW-001
title: Feature branch workflow followed, with clear and approved pull requests
question: "Open your last ten pull requests. Would a stranger know what each one did and who approved it?"
summary: Recent changes came from feature branches through pull requests that say what changed and why, and someone other than the author approved each one before it merged.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github]
effort: s
group: Pull requests
related: [GIT-005, GIT-007, FLOW-002, FLOW-003, FLOW-008]
origin: rodric
source: voice-note-06
---

## Why it matters

A pull request called "fixes" with an empty description passes every automated rule. The reviewer cannot tell what it is meant to do, so they click approve. Six months later something breaks, and the only record of why the code exists is the word "fixes".

Review is the last point where a person can stop a bad change. If the author approves their own work, or an admin merges without waiting, that point is gone and unreviewed code reaches your customers.

GIT-005 checks the settings, and GIT-007 checks that commits come through pull requests. This item reads the pull requests themselves.

## What good looks like

- Each change has its own branch with a name that says what it is, such as `feature/refund-emails` or `fix/login-loop`.
- The description says what changed, why, and how it was tested. It links to the ticket if there is one.
- Someone other than the author approved it before the merge.
- One pull request does one thing.

## How to verify

1. Pull the last 30 merged pull requests, with the length of the description and the approvers.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 30 --json number,title,headRefName,author,body,reviews \
     --jq '.[] | {n: .number, title, branch: .headRefName, author: .author.login, body_length: (.body | length),
       approved_by: ([.reviews[] | select(.state=="APPROVED") | .author.login] | unique)}'
   ```

   Set aside bot updates and staging to main releases. They follow other rules.

2. List those with no approval, or an approval only from the author's own bot. Check for an approval that came after the merge.

   ```bash
   gh pr view "$PR" -R "$OWNER/$REPO" --json mergedAt,mergedBy,reviews \
     --jq '{mergedAt, merged_by: .mergedBy.login, reviews: [.reviews[] | {by: .author.login, state, submittedAt}]}'
   ```

3. Read ten descriptions. Without opening the code, can you say what changed and why? An untouched template counts as empty.

4. Look at the branch names. They do not need a strict format. `patch-1`, `test2` and people's names tell you nothing.

5. Check for a template.

   ```bash
   git ls-files | grep -iE 'pull_request_template'
   ```

## Evidence to capture

- Out of the sample: how many had an approval from someone else before the merge.
- How many had a description you could understand.
- Numbers of the ones that failed, with the reason.
- Three or four typical branch names.

## Verdict

- **Pass**: Every sampled pull request was approved by someone else before it merged, and at least 9 of the 10 you read are clear.
- **Partial**: All were approved, but several descriptions are empty or say nothing useful.
- **Fail**: Pull requests are merged with no approval from another person, or empty descriptions are normal.

## How to fix

Require one approval in the branch rules (GIT-005). Then add a short template. A long one gets ignored.

```markdown
<!-- .github/pull_request_template.md -->
## What and why

## How I tested it

## Anything risky (migrations, config, money, permissions)
```

Coding agents write good descriptions when you ask. Add a line to the agent context file (GIT-013) that says every pull request must explain why. Send back the ones that do not. After two weeks it becomes a habit.

## Exceptions

- A solo developer has nobody to approve. An AI review and a clear description are the minimum, until someone else joins.
- Bot updates can merge without a person when the tests are trusted (DEP-002).
- Emergency fixes follow FLOW-007 and get their review afterwards.

## Ask the human

- "These pull requests were merged without an approval: [numbers]. What was the reason?"
