---
id: SUPPLY-003
title: CI tokens and secrets have only the access each job needs
question: "If a test dependency turned hostile, could your CI push to main or deploy to production?"
summary: Each workflow states its token permissions and starts from read-only. Deploy secrets reach only the deploy job, and code from outside contributors never runs with secrets or write access.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github, ci]
effort: s
group: CI pipeline
related: [SUPPLY-002, SUPPLY-007, IAM-008, GIT-005, SECRET-006]
origin: added
---

## Why it matters

Every GitHub Actions job can use a token for your repository. If the default is read and write, a job that only runs the linter can also push commits, change releases and publish packages. So can every package and action inside that job.

A CI job runs a lot of code you did not write. You cannot check all of it. You can decide that when one piece turns bad, it finds a read-only token and no deploy secrets.

## What good looks like

- The default token setting for the repository or organization is read-only.
- Each workflow has a `permissions:` block. Write access is given to the single job that needs it.
- No workflow uses `write-all`.
- Deploy secrets are in a protected environment and only the deploy job can read them.
- Pull requests from forks run without secrets. No workflow uses `pull_request_target` to check out and run the pull request's code.
- Workflows do not paste pull request titles or branch names straight into a shell script.

## How to verify

1. Read the default for the repository. This needs admin access.

   ```bash
   gh api "repos/$OWNER/$REPO/actions/permissions/workflow" \
     --jq '{default_workflow_permissions, can_approve_pull_request_reviews}'
   ```

2. Find workflows with no `permissions:` block, and any with broad access.

   ```bash
   find .github/workflows -name '*.y*ml' -exec grep -LE '^[[:space:]]*permissions:' {} +
   grep -rnE "write-all|:[[:space:]]*write([[:space:]]|$)" .github/workflows
   ```

   For each `write`, name the step that needs it. Check whether it is set on one job or on the whole workflow.

3. Prove it from a real run. Open a recent CI log and expand "Set up job", then "GITHUB_TOKEN Permissions". That list is what the job really had.

4. Find risky triggers and script injection.

   ```bash
   grep -rnE "pull_request_target|workflow_run" .github/workflows
   grep -rnE "\\$\{\{[^}]*(github\.head_ref|github\.event\.(issue|pull_request|comment|review|head_commit)[^}]*\.(title|body|message|ref|label))" .github/workflows
   ```

   For the first list, check whether the job also checks out the pull request's code. For the second, check whether the value is used inside a `run:` block.

5. List where secrets are used, by name.

   ```bash
   grep -rnoE "secrets\.[A-Za-z0-9_]+|secrets: inherit" .github/workflows | sort -u
   gh api "repos/$OWNER/$REPO/environments" --jq '.environments[] | {name, rules: [.protection_rules[].type]}'
   ```

   A deploy secret in a job that also installs dependencies and runs tests is a finding.

## Evidence to capture

- The default token setting.
- Workflows with no block, and each write permission with its reason.
- The permissions shown in one real run.
- Jobs that can read deploy secrets, and the rules on their environment.
- Any risky trigger or injection, with file and line.

## Verdict

- **Pass**: The default is read-only, every write permission has a reason and sits on one job, deploy secrets are limited to deploy jobs, and there is no risky trigger or injection.
- **Partial**: Effective permissions are read-only for most jobs, but some workflows depend on the default, or write access is set wider than needed.
- **Fail**: Ordinary test or build jobs get write access, a workflow uses `write-all`, or code from an outside pull request can run with secrets or a write token.

## How to fix

Set the default to read-only in the repository or organization settings, under Actions. Then state it in each workflow.

```yaml
permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps: [...]

  release:
    needs: test
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: write # creates the GitHub release
    steps: [...]
```

Any permission you leave out of the block is set to none, so run the workflow once and add back only what fails.

Move deploy secrets into an environment that accepts only your main branch. Use OIDC for cloud access, so there is no stored key to steal. Pass untrusted values through `env:` and quote the variable in the script.

On other CI systems, use protected branches, protected variables and separate runners to get the same result.

## Exceptions

- Bots that label or comment on outside pull requests can use `pull_request_target`, as long as they never check out or run the pull request's code.
- A release job needs write access. Keep it separate from the job that runs tests.

## Ask the human

- "Which workflow deploys to production, and who can change it without a review?"
- "Do you accept pull requests from people outside the organization?"

## References

- [GitHub: workflow permissions syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions)
- [GitHub: secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)
