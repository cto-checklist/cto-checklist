---
id: SECRET-004
title: No secrets are committed to git, and scanning keeps it that way
question: "Has anyone actually scanned your full git history for leaked keys?"
summary: A scan of the whole git history finds no live secret, a scanner blocks new ones before they merge, and anything found in the past has been revoked.
severity: critical
stage: foundation
scope: [org, project]
applies_when: []
automation: auto
evidence: [repo, github, ci]
effort: s
group: Secret security
related: [GIT-017, GIT-020, SECRET-003, SECRET-007]
origin: rodric
source: voice-note-04
legacy_ids: [SEC-004]
---

## Why it matters

Git never forgets. Someone commits a key, notices, and deletes it in the next commit. The file is clean and the key is still there, one `git log` away, for everyone who ever clones the repo.

If the repo is public for even a minute, assume the key was taken. Bots watch for new commits and try keys right away. If it is private, every past contractor's laptop still has a copy.

GIT-017 asks whether the files in the repo today are clean. This item covers the whole history, and the guard that stops the next one.

## What good looks like

- A full history scan is clean, or every finding is explained.
- Any real secret ever committed has been revoked, not only deleted.
- GitHub secret scanning and push protection are on, or an equivalent.
- A scanner runs on every pull request and blocks the merge.
- `.gitignore` covers `.env` files and keys.

## How to verify

1. Scan the full history. Use a full clone, because a shallow one hides most of it.

   ```bash
   git rev-parse --is-shallow-repository      # must say false
   gitleaks git --redact --report-format json --report-path /tmp/gitleaks.json .
   jq -r '.[] | "\(.RuleID) \(.File):\(.StartLine) \(.Commit[0:7]) \(.Date)"' /tmp/gitleaks.json | sort | uniq
   ```

   `--redact` keeps the values out of the report. Leave it on.

2. Sort the findings: test data, public key, sandbox key, or real secret. For each real one, ask the owner whether it was revoked and when. Do not try the key yourself.

3. Check which secret files were ever committed.

   ```bash
   git log --all --diff-filter=A --name-only --format= \
     | grep -E "(^|/)\.env($|\.)|\.(pem|key|p12|pfx)$|credentials|service-account" \
     | grep -vE "example|sample|template" | sort -u
   ```

4. Check GitHub's own protection. These settings are visible only to repo admins.

   ```bash
   gh api "repos/$OWNER/$REPO" --jq '.security_and_analysis | {secret_scanning, secret_scanning_push_protection}'
   gh api "repos/$OWNER/$REPO/secret-scanning/alerts?state=open" --jq '.[] | "\(.number) \(.secret_type) \(.created_at)"'
   ```

   Keep the filter on the second command. The raw response includes the secret itself.

5. Find the scanner in CI and in hooks.

   ```bash
   git grep -nEi "gitleaks|trufflehog|detect-secrets|git-secrets|ggshield" -- '.github/*' '.husky/*' '.pre-commit-config.yaml' 'lefthook.yml' package.json
   ```

6. Prove the scanner works. In a throwaway clone, stage a file with a fake key in a real format, then run `gitleaks git --staged --redact .`. It must exit with an error. Never push it.

7. Check the ignore rules.

   ```bash
   git check-ignore -v .env .env.local .env.production server.key
   ```

## Evidence to capture

- Number of findings by type, with file and commit, values redacted.
- For each real secret: revoked or not, and the date.
- Status of secret scanning, push protection and open alerts.
- The CI job that scans, and the result of the fake key test.

## Verdict

- **Pass**: The history holds no live secret, push protection or a blocking CI scan is on, and the fake key was caught.
- **Partial**: No live secret was found, but the guard is only a local hook that people can skip, or old secrets were revoked with no record of it.
- **Fail**: Any secret in the history still works, or nothing scans for new ones.

## How to fix

**Revoke first.** Issue a new key, deploy it, and kill the old one. Cleaning the history comes second, because it does not undo a leak.

Then add the guards:

1. Turn on secret scanning and push protection in the repo's security settings. Private repos need a paid GitHub plan for this.
2. Add a CI job, and make it a required check.

   ```yaml
   - uses: actions/checkout@v4
     with: { fetch-depth: 0 }
   - uses: gitleaks/gitleaks-action@v2
     env:
       GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
       GITLEAKS_LICENSE: ${{ secrets.GITLEAKS_LICENSE }}   # needed for organisations
   ```

3. Add the staged scan as a pre-commit hook, so mistakes are caught before they leave the laptop.

Rewriting history with `git filter-repo` is optional once the keys are dead. It changes every commit id and everyone must clone again. It is worth it before you make a repo public.

## Exceptions

- Sandbox keys committed on purpose so the repo runs at once are allowed (see GIT-002 and GIT-018). List them in the scanner's allowlist with a comment.
- Public identifiers, such as publishable payment keys, are not secrets.

## Ask the human

- "The scan found `[type]` in commit `[sha]`. Was that key revoked, and when?"
- "Has this repo ever been public?"
