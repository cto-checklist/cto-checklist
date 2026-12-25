---
id: SUPPLY-004
title: Pushes that contain a secret are blocked
question: "An engineer commits a live API key at 6pm. Does the push fail, or does it go through?"
summary: The code host scans every push for known secret formats and rejects it before the key reaches the server. Bypasses are visible to an owner and open alerts are dealt with.
severity: critical
stage: foundation
scope: [org, project]
applies_when: []
automation: assisted
evidence: [github, repo, human]
effort: s
group: CI pipeline
related: [GIT-017, SECRET-004, SECRET-001, SUPPLY-003, IAM-008]
origin: added
---

## Why it matters

Once a key reaches the code host, treat it as leaked. It is in the history, in every clone and in the CI cache. On a public repository, bots find it within minutes. Deleting the line changes nothing. The key has to be replaced.

Blocking the push costs an engineer one minute. Cleaning up after it costs a day, and sometimes a cloud bill for someone else's machines.

GIT-017 and SECRET-004 check whether secrets are already in the repository. This item checks the gate that stops the next one.

## What good looks like

- Secret scanning and push protection are on for every active repository.
- New repositories get both automatically.
- Someone sees each bypass and checks the reason.
- Open alerts are handled quickly. The key is replaced first, then the alert is closed.
- The company's own key formats are covered by custom patterns where the tool supports them.

## How to verify

1. Read the setting for the repository. This needs admin access.

   ```bash
   gh api "repos/$OWNER/$REPO" --jq '.security_and_analysis
     | {scanning: .secret_scanning.status, push_protection: .secret_scanning_push_protection.status}'
   ```

   A `null` means that your token cannot see it, or that the plan does not include it. It is not a pass.

2. Check every active repository in the organization.

   ```bash
   gh api --paginate "orgs/$ORG/repos?per_page=100" \
     --jq '.[] | select(.archived | not) | [.full_name, .security_and_analysis.secret_scanning_push_protection.status // "unknown"] | @tsv'
   ```

3. List open alerts. The API response contains the secret itself, so select only the safe fields.

   ```bash
   gh api --paginate "repos/$OWNER/$REPO/secret-scanning/alerts?state=open" \
     --jq '.[] | {number, secret_type, created_at, push_protection_bypassed}'
   ```

4. If GitHub's feature is not in use, look for an equivalent. A local hook helps, but anyone can skip it with `--no-verify`. A CI scan runs after the push, so the key has already left the laptop.

   ```bash
   grep -rnE "gitleaks|trufflehog|ggshield|detect-secrets" \
     .pre-commit-config.yaml .husky lefthook.yml package.json .github/workflows .gitlab-ci.yml 2>/dev/null
   ```

5. Prove it with permission, in an empty private test repository with the same settings. Use a revoked token of a supported type. The push should be rejected. Never do this with a live key.

## Evidence to capture

- Status of scanning and push protection for each active repository.
- Number, type and age of open alerts. Never the value.
- Recent bypasses and who reviewed them.
- The output of the rejected test push, with the token removed.

## Verdict

- **Pass**: Every active repository blocks pushes that contain known secret types, new ones inherit the setting, and there is no open alert for a live key.
- **Partial**: Secrets are caught by a local hook or a CI scan but the server does not block them, or some low-risk repositories are not covered.
- **Fail**: Nothing checks for secrets when code is pushed, or an alert for a key that may still work has been ignored.

## How to fix

Turn it on for one repository:

```bash
gh repo edit "$OWNER/$REPO" --enable-secret-scanning
gh repo edit "$OWNER/$REPO" --enable-secret-scanning-push-protection
```

For the whole organization, apply a security configuration in the organization's settings and make it the default for new repositories. Private repositories need the GitHub Secret Protection product, which is paid.

If you do not buy it, use GitGuardian, Gitleaks or an equivalent in a local hook, and run the same scan in CI as a required check. Your CI scan will find leaks after the push, so agree that every finding means replacing the key.

Work through the open alerts next. Replace the key, check its use logs, then close the alert.

## Exceptions

- Test keys that a vendor publishes in its documentation are not secrets. Mark them as test values.
- On a self-hosted git server, a server-side hook that rejects secrets is a full pass.

## Ask the human

- "Who gets the alert when someone bypasses the block?"
- "Are these [count] open alerts for keys that have been replaced?"

## References

- [GitHub: push protection](https://docs.github.com/en/code-security/concepts/secret-security/push-protection)
- [GitHub: secret scanning REST API](https://docs.github.com/en/rest/secret-scanning/secret-scanning)
