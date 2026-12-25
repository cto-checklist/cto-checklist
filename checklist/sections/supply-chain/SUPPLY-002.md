---
id: SUPPLY-002
title: Third-party GitHub Actions are locked to an exact commit
question: "Who can change the code that runs in your CI with your deploy keys, without you noticing?"
summary: Every action from outside your organization is fixed to a full commit SHA, or covered by a GitHub workflow lockfile. A moved tag cannot change what runs in your pipeline.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github]
effort: s
group: CI pipeline
related: [SUPPLY-001, SUPPLY-003, SUPPLY-007, DEP-002, DEPLOY-001]
origin: added
---

## Why it matters

`uses: some-org/some-action@v4` looks like a fixed version. It is a git tag, and the owner of that repository can point it at different code at any time. So can anyone who steals the owner's token.

This happened in March 2025. Attackers changed the tags of `tj-actions/changed-files`, a widely used action, to code that printed CI secrets into build logs. Repositories that used a tag ran it on their next build without changing anything. Repositories fixed to an earlier commit did not.

## What good looks like

- Every third-party `uses:` line ends in a 40-character commit SHA, with the version in a comment. A workflow lockfile at `.github/workflows/actions.lock` is an equally good answer.
- Calls to reusable workflows in other repositories use a commit SHA. The lockfile does not cover those calls.
- Dependabot, Renovate or an equivalent proposes updates, so fixed versions do not go stale.
- The repository or organization setting requires pinned actions.
- There are few third-party actions, and each one is worth its risk.

## How to verify

1. List every action that is not on a full commit SHA. Local actions are left out.

   ```bash
   grep -rnE "uses:" .github/workflows .github/actions 2>/dev/null \
     | grep -vE "uses:[[:space:]]*['\"]?(\./|\\$/)|@[0-9a-f]{40}|@sha256:[0-9a-f]{64}"
   ```

   No output means every reference is fixed.

2. Check for a workflow lockfile.

   ```bash
   ls -l .github/workflows/actions.lock 2>/dev/null
   ```

   If it exists, open it and confirm that each workflow with a tag reference is listed under `workflows`.

3. Confirm that a pinned SHA is a real release of that action. GitHub can show a commit from a fork under the original repository, so check it against the tag named in the comment.

   ```bash
   gh api "repos/$ACTION_OWNER/$ACTION_REPO/commits/$TAG" --jq .sha
   ```

   Do this for actions that receive secrets first. A moved major tag such as `v4` may differ for a good reason, so compare with the exact release tag.

4. Read the repository settings. This needs admin access.

   ```bash
   gh api "repos/$OWNER/$REPO/actions/permissions" --jq '{allowed_actions, sha_pinning_required}'
   ```

5. Check that something updates the pins.

   ```bash
   grep -n -A4 "github-actions" .github/dependabot.yml
   grep -rn "github-actions\|helpers:pinGitHubActionDigests" renovate.json .github/renovate.json 2>/dev/null
   ```

## Evidence to capture

- The number of third-party references, and each unpinned one with file and line.
- Which unpinned actions run in jobs with secrets or write access.
- The repository's pinning setting.
- The update tool's configuration.

## Verdict

- **Pass**: Every third-party action and outside reusable workflow is fixed by SHA or lockfile, and a tool keeps them current.
- **Partial**: Third-party actions are fixed but nothing updates them, or the only tag references left are to actions published by GitHub itself.
- **Fail**: Any other third-party action runs from a tag or branch.

## How to fix

Pick one of two routes.

**Lockfile.** GitHub's extension records the exact commit of every action, including the actions those actions use.

```bash
gh extension install github/gh-actions-lock
gh actions-lock
```

It may also rewrite some `uses:` lines, so read the full diff before you commit.

**Commit SHA.** Put the SHA in the workflow, with the version beside it. Look up the SHA with the command in step 3.

```yaml
- uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
```

A SHA fixes that one action. It does not fix other actions it calls by tag. The lockfile does.

Then add the `github-actions` ecosystem to Dependabot and turn on the setting that requires pinned actions. Remove any action that you could replace with two lines of shell.

## Exceptions

- Actions in your own organization can use a tag if the people who can move that tag could already change this repository.
- On GitLab, CircleCI or another CI system, apply the same rule to outside includes, orbs and job images. Mark this not applicable only if the pipeline runs no outside code.

## Ask the human

- "Do you rely on any third-party action that has to follow a moving tag? Why?"

## References

- [GitHub: secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)
- [GitHub: workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles)
- [CISA: compromise of tj-actions/changed-files](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-tj-actionschanged-files-cve-2025-30066-and-reviewdogaction)
