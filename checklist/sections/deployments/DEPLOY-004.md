---
id: DEPLOY-004
title: Production deployments are tagged
question: "What exact version is running in production right now?"
summary: Every production deployment automatically creates a Git tag with a consistent name, so you can list every release and see which commit was live at any time. Staging deploys do not need tags.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, github]
effort: s
group: Release management
related: [DEPLOY-001, ERR-005, FLOW-005, RR-001]
origin: rodric
source: voice-note-10
---

## Why it matters

A customer reports that their totals have been wrong "since about Tuesday". With tags, you compare Tuesday's release with Monday's and read the diff. Without them, you match merge times against chat messages and guess.

Rollback has the same problem. "Go back to the last good version" is an instruction only if the last good version has a name.

## What good looks like

- Each production deploy has a tag pointing at the exact commit that was shipped.
- The pipeline creates the tag after the deploy succeeds. Nobody has to remember.
- Names follow one pattern, for example `v1.4.2` or `prod-20260214-1507`.
- Staging and dev deploys are not tagged, so the tag list reads as the production history.
- Tags are never moved or reused.

## How to verify

1. List recent tags with their dates.

   ```bash
   git fetch --tags
   git for-each-ref refs/tags --sort=-creatordate --count=20 \
     --format='%(creatordate:iso) %(refname:short) %(objectname:short)'
   ```

   Check that the names follow one pattern.

2. List recent production deploys and look for a tag on each exact commit.

   ```bash
   gh api "repos/$OWNER/$REPO/deployments?environment=production&per_page=10" \
     --jq '.[] | [.sha, .created_at] | @tsv' |
   while read -r sha at; do
     echo "$at ${sha:0:7} tag: $(git tag --points-at "$sha" | paste -sd, -)"
   done
   ```

   Use `--points-at`, not `--contains`. The second one also lists every later tag, so an untagged deploy looks tagged. If the repo does not use GitHub deployments, take the commits from the successful runs of the deploy workflow.

3. Find where tags are created.

   ```bash
   git grep -nIE "git tag|gh release create|action-gh-release|semantic-release|release-please|changesets/action" \
     -- .github package.json
   ```

   Confirm that this runs only for production.

4. Compare production with the latest tag. Read the version from a version endpoint, a response header or the hosting dashboard.

## Evidence to capture

- The naming pattern and the latest five tags.
- Of the last ten production deploys, how many have a tag on the exact commit.
- The file and line that creates tags, or "manual".
- The version running in production and the tag that matches it.

## Verdict

- **Pass**: Each of the last ten production deploys has a tag on its commit, names follow one pattern, and the pipeline creates them.
- **Partial**: Deploys are tagged but by hand, one or two are missing, or staging deploys are tagged too and clutter the list.
- **Fail**: Production deploys are not tagged, or the tags do not match what was deployed.

## How to fix

Add a job that runs after a successful production deploy.

```yaml
tag:
  needs: deploy
  runs-on: ubuntu-latest
  permissions:
    contents: write
  steps:
    - uses: actions/checkout@v4
    - run: |
        TAG="prod-$(date -u +%Y%m%d-%H%M%S)"
        git tag "$TAG" "$GITHUB_SHA"
        git push origin "$TAG"
```

Date tags suit an app that ships continuously. Use semantic versions if customers see the number. Pass the same value to your error tracker as the release (ERR-005), and show it at a version endpoint.

## Exceptions

- A flow where pushing a tag triggers the deploy is fine. A failed deploy then leaves a tag behind, so record which tags actually went live.
- A platform that keeps a permanent, searchable list of deploys with commit ids covers much of this. Tags are still preferred, because they survive a change of platform.

## Ask the human

- "Which commit is live right now, and how did you find out?"
