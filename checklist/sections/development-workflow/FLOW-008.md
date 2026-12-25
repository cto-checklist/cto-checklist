---
id: FLOW-008
title: Pull requests are small and merge quickly
question: "Did anyone really read that 3,000-line pull request?"
summary: The typical pull request is under 400 changed lines and merges within two working days. Larger ones are rare and have a reason.
severity: recommended
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [github]
effort: m
group: Pull requests
related: [FLOW-001, FLOW-002, GIT-009, FF-001, ANA-005]
origin: added
---

## Why it matters

A 100-line change gets ten comments. A 3,000-line change gets "looks good to me". The reviewer is not lazy. Nobody can hold that much in their head, so the biggest and riskiest changes get the weakest review.

Coding agents make this sharper. They can write 3,000 lines in an afternoon, and reading them still takes a person a day. Review becomes the slow step, and the easy way out is to stop reading.

Slow pull requests hurt as well. A branch that waits two weeks collects conflicts and hides work that everyone thought was done.

## What good looks like

- The median pull request changes fewer than 400 lines, without lockfiles and generated files.
- Pull requests over 1,000 lines are rare, and the description says why.
- The first review comes within one working day.
- The median time from open to merge is under two working days.
- Big features ship in slices, behind a flag if they are not finished.

## How to verify

1. Get the medians for the last 100 merged pull requests.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 100 --json additions,deletions,createdAt,mergedAt,author \
     --jq '[.[] | select(.author.is_bot | not)] | {
       count: length,
       median_lines: (map(.additions + .deletions) | sort | .[length/2 | floor]),
       over_1000: (map(select(.additions + .deletions > 1000)) | length),
       median_hours: (map((.mergedAt | fromdateiso8601) - (.createdAt | fromdateiso8601)) | sort | .[length/2 | floor] / 3600)
     }'
   ```

   Hours include nights and weekends. Two working days is roughly 48 to 72 hours.

2. List the ten largest.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state merged --limit 100 --json number,title,additions,deletions,changedFiles \
     --jq 'sort_by(-(.additions + .deletions)) | .[0:10] | .[] | "#\(.number) +\(.additions) -\(.deletions) files=\(.changedFiles) \(.title)"'
   ```

3. Open those ten. Set aside lockfiles, generated code, renames and pure deletions. For the rest, count the human comments and the minutes between opening and approval. A 2,000-line change approved in four minutes was not read.

4. Look at what is waiting now.

   ```bash
   gh pr list -R "$OWNER/$REPO" --state open --limit 100 --json number,title,createdAt,isDraft \
     --jq 'sort_by(.createdAt) | .[] | select(.isDraft | not) | "\(.createdAt[0:10]) #\(.number) \(.title)"'
   ```

## Evidence to capture

- Median lines, median hours, and the count over 1,000 lines.
- The largest real ones, with the number of review comments and the time to approval.
- The oldest open pull request that is ready for review.

## Verdict

- **Pass**: The median is under 400 lines and under two working days, and the large ones have a reason and a real review.
- **Partial**: One of the two medians is over the line, or several large pull requests have no reason.
- **Fail**: Both medians are over the line, or large changes are regularly approved with no sign that anyone read them.

## How to fix

- Split by step: first the migration, then the backend, then the screen. Each one merges by itself.
- Put unfinished work behind a feature flag, so it can merge early.
- Keep renames and formatting in their own pull request.
- Tell coding agents the limit in the context file, and ask them to plan the split before they write code.
- Agree that reviewing comes before starting new work.

Mark generated files in `.gitattributes`, so GitHub folds them in the diff.

```gitattributes
src/generated/** linguist-generated=true
pnpm-lock.yaml   linguist-generated=true
```

Do not turn these numbers into targets for individuals. People will split changes in silly ways to meet them.

## Exceptions

- Automated refactors, deletions, vendored code and first imports can be large. The description should say how it was made and what to check.
- A team of one or two can review large changes together on a call. Note that in the pull request.

## Ask the human

- "This pull request changed [count] lines and was approved in [minutes]. How was it reviewed?"
- "What do pull requests usually wait for?"
