---
id: FLOW-005
title: Merge strategy preserves history
question: "Could you trace exactly what changed in your last release?"
summary: Pull requests merge with a regular merge commit. Squash and rebase merging are switched off, and nobody rewrites the history of a shared branch.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github]
effort: s
group: Merging
related: [GIT-005, FLOW-004, FLOW-006, RR-001, DEPLOY-004]
origin: rodric
source: voice-note-06
---

## Why it matters

A squash merge turns twelve careful commits into one blob of 900 lines. A month later `git bisect` points at that blob, and you still do not know which part broke checkout. The step that explained it was thrown away at merge time.

Squashing also breaks the path from staging to main. Git no longer sees that the two branches hold the same work. You get conflicts on code that was already merged, and people "fix" them by hand and lose changes.

The rule is simple. If the branch history is messy, clean it up in the branch before you merge. After the merge, nobody touches it.

## What good looks like

- "Allow merge commits" is on. "Allow squash merging" and "Allow rebase merging" are off.
- Recent pull requests show up on the main line as merge commits with two parents.
- Authors tidy their own branch before the merge, for example with an interactive rebase.
- Staging moves to production by fast-forward or by a regular merge, so both branches share the same commits.
- Nobody has force-pushed to `main` or `staging`.

## How to verify

1. Read the repo settings. They come back as `null` if you do not have enough access.

   ```bash
   gh api "repos/$OWNER/$REPO" --jq '{allow_merge_commit, allow_squash_merge, allow_rebase_merge}'
   ```

2. Check whether a branch rule overrides them.

   ```bash
   gh api "repos/$OWNER/$REPO/rules/branches/main" \
     --jq '.[] | select(.type=="pull_request" or .type=="required_linear_history") | {type, methods: .parameters.allowed_merge_methods}'
   ```

   A `required_linear_history` rule forbids merge commits, so it contradicts this item.

3. See how recent pull requests were really merged. Two parents mean a merge commit. One parent means squash or rebase.

   ```bash
   git fetch origin
   gh pr list -R "$OWNER/$REPO" --state merged --limit 20 --json number,mergeCommit \
     --jq '.[] | select(.mergeCommit != null) | "\(.number) \(.mergeCommit.oid)"' | while read -r n sha; do
     echo "#$n parents=$(git rev-list --parents -n 1 "$sha" | awk '{print NF-1}')"
   done
   ```

4. Check that main and staging still share history.

   ```bash
   git log --oneline origin/staging..origin/main | head
   ```

   Merge commits here are normal. The same work under two different commit ids is a sign of squashing or rebasing between the branches.

5. Look for force pushes on shared branches.

   ```bash
   for b in main staging; do
     gh api "repos/$OWNER/$REPO/activity?ref=refs/heads/$b&activity_type=force_push" \
       --jq '.[] | "\(.ref) \(.timestamp) \(.actor.login)"'
   done
   ```

6. Test it on the last release. List its commits and see whether each step makes sense by itself.

   ```bash
   git log --oneline --graph "$PREVIOUS_TAG..$LATEST_TAG"
   ```

## Evidence to capture

- The three merge settings and any rule that overrides them.
- Out of the last 20 merges: how many are merge commits.
- Force pushes on shared branches, with dates.
- Whether staging and main share commits.

## Verdict

- **Pass**: Only merge commits are allowed, recent merges have two parents, and no shared branch was force-pushed in the time you can see.
- **Partial**: Merge commits are the habit, but squash or rebase is still allowed in the settings, or was used once or twice.
- **Fail**: Squash or rebase is the normal way to merge, or someone rewrote the history of a shared branch.

## How to fix

An admin can change the settings in one command.

```bash
gh api -X PATCH "repos/$OWNER/$REPO" \
  -F allow_merge_commit=true -F allow_squash_merge=false -F allow_rebase_merge=false
```

Remove "Require linear history" from the branch rules if it is on, and block force pushes (GIT-005).

Then tell the team how to clean up before review:

```bash
git rebase -i origin/staging
git push --force-with-lease        # your own feature branch only
```

GitHub's merge button cannot do a true fast-forward. If you want one from staging to main, a release job with its own bypass can run `git merge --ff-only` and push. A regular merge commit is also fine.

Leave old squashed history alone. Rewriting it would break the same rule.

## Exceptions

- A team that squashes on purpose can waive this in writing. The case is stronger when every pull request is small and does one thing (FLOW-008), and when there is no staging branch to keep in step.
- Open source projects often squash commits from outside contributors.
- Removing a leaked secret or a huge file can justify one planned rewrite. Tell everyone first.

## Ask the human

- "Squash merging is on. Did you choose that, or is it the default nobody changed?"
- "[Name] force-pushed to [branch] on [date]. What happened?"
