---
id: DEBT-007
title: Dependencies do not fall years behind
question: "Any dependencies more than two major versions behind?"
summary: Major dependencies stay within two major versions of the latest release, no critical or high vulnerability is left open, and update pull requests get merged instead of piling up.
severity: recommended
severity_note: An open critical or high vulnerability in code you run is a critical finding under DEP-001.
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, github, runtime]
effort: m
group: Metrics
related: [DEP-001, DEP-002, DEP-003, DEBT-009]
origin: rodric
source: voice-note-02
---

## Why it matters

One skipped upgrade is a morning's work. Four skipped major versions is a project, because each one changed something and you now face all the changes together. Teams at that point stop upgrading.

Then a serious vulnerability is announced. The fix only exists for a version you cannot reach this week. That is the day the debt becomes due, with interest.

DEP-001 and DEP-002 check for vulnerabilities and for an update tool. This item looks at the backlog: how far behind you are, and whether updates get merged.

## What good looks like

- The framework, the ORM, the auth library and the payment SDK are within two major versions of the latest.
- No critical or high vulnerability is open without a written reason.
- Dependabot, Renovate or an equivalent opens update PRs.
- Those PRs are merged within about two weeks. The oldest is under a month old.
- Blocked upgrades are on the debt list with the reason.

## How to verify

1. List outdated packages. Use the line for the project's stack.

   ```bash
   pnpm outdated            # or: npm outdated
   pip list --outdated
   bundle outdated
   composer outdated --direct
   go list -u -m all | grep '\['
   ```

   Most of these return a non-zero exit code when something is outdated. That is expected.

2. Count the packages two or more major versions behind. For the ten most important ones, write down current version, latest version and the gap.

3. Check for vulnerabilities.

   ```bash
   pnpm audit --audit-level high     # or: npm audit --audit-level=high
   uvx pip-audit -r requirements.txt
   govulncheck ./...
   composer audit
   ```

   With access to security alerts on GitHub:

   ```bash
   gh api --paginate "repos/$OWNER/$REPO/dependabot/alerts?state=open&per_page=100" \
     --jq '.[] | select(.security_advisory.severity == "critical" or .security_advisory.severity == "high")
           | [.created_at[0:10], .security_advisory.severity, .dependency.package.name] | @tsv'
   ```

4. Look at the update PRs waiting for review.

   ```bash
   for app in dependabot renovate; do
     gh pr list --repo "$OWNER/$REPO" --app "$app" --state open --limit 100 --json createdAt,title \
       --jq 'sort_by(.createdAt) | .[] | "\(.createdAt[0:10]) \(.title)"'
   done
   ```

5. Check whether they get merged. Run the same command with `--state merged` and look at the last 90 days.

6. Try the easiest overdue major upgrade on a local branch and run the tests. This shows whether upgrades are safe here, or only look that way.

## Evidence to capture

- The number of outdated packages and how many are two or more majors behind.
- The table of the ten most important packages.
- Open critical and high vulnerabilities, with their age.
- Open update PRs: how many, and the date of the oldest.

## Verdict

- **Pass**: No important package is more than two majors behind, no critical or high vulnerability is open without a reason, and update PRs are merged regularly.
- **Partial**: One or two named packages are far behind with a plan, or update PRs are over a month old.
- **Fail**: Several important packages are years behind, known serious vulnerabilities are ignored, or update PRs pile up unread.

## How to fix

1. Fix open critical and high vulnerabilities first.
2. Turn on Renovate or Dependabot. Group minor and patch updates into one weekly PR, so nobody drowns.
3. Merge patch updates automatically when tests pass, once you trust the tests. Wait a few days after a release before taking it, to avoid compromised packages.
4. Upgrade the framework one major version at a time, each in its own PR. An agent following the official migration guide does most of the work.
5. Remove packages you do not use. That is the cheapest upgrade.

## Exceptions

- A package can be pinned to an old version because the new one drops something you need. Write down why, and confirm the old line still gets security fixes.
- A stable, finished package with no recent releases is fine. DEP-003 covers abandoned ones.

## Ask the human

- "Which upgrade have you been putting off, and what is stopping it?"
