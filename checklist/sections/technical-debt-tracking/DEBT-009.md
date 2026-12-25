---
id: DEBT-009
title: No runtime, database or OS is past its end of life
question: "Which of your servers runs software that stopped getting security fixes?"
summary: Every language runtime, framework, database engine and base operating system still gets security fixes from its maker. Anything within six months of its end date has a planned upgrade.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, runtime, cloud, human]
effort: m
group: Metrics
related: [DEBT-007, DEP-001, DEP-003]
origin: added
---

## Why it matters

Package scanners look at your libraries. They often say nothing about the runtime, the database or the operating system underneath. Those stop getting security fixes on a date that was published years ahead, and nothing on your screen changes that day.

It also costs money and choice. Cloud providers charge extra to keep an old database version running, or they upgrade it for you on their own schedule. A forced major database upgrade is a bad way to find out which queries break.

## What good looks like

- One list has every runtime, framework, database, cache and base image with its version and end-of-life date.
- Nothing in production is past its date.
- Anything within six months of its date has an owner and an upgrade date.
- Local, CI and production run the same major version.
- Somebody gets a reminder. Nobody relies on memory.

## How to verify

1. Collect versions from the repo.

   ```bash
   git ls-files | grep -E "(^|/)Dockerfile" | xargs grep -hE "^FROM" 2>/dev/null | sort -u
   cat docker-compose*.yml compose*.y*ml 2>/dev/null | grep -E "^\s+image:" | sort -u
   cat .nvmrc .node-version .python-version .ruby-version .tool-versions 2>/dev/null
   grep -nE '"(node|php)":|^go [0-9]|requires-python|^ruby ' package.json composer.json go.mod pyproject.toml Gemfile 2>/dev/null
   grep -rnE "node-version|python-version|go-version|php-version|runs-on" .github/workflows 2>/dev/null | sort -u | head -20
   ```

2. Get the versions that really run in production. The repo can be wrong. With read access:

   ```bash
   aws rds describe-db-instances --query "DBInstances[].{db:DBInstanceIdentifier,engine:Engine,version:EngineVersion}"
   aws lambda list-functions --query "Functions[].{name:FunctionName,runtime:Runtime}"
   gcloud sql instances list --project="$PROJECT_ID" --format="table(name,databaseVersion)"
   ```

   Otherwise run `select version();` on the database, or read the version in the hosting dashboard.

3. Look up each end date. The endoflife.date service covers most products and has a simple API.

   ```bash
   for p in nodejs postgresql redis; do
     echo "== $p"
     curl -s "https://endoflife.date/api/$p.json" | jq -r '.[0:8][] | "\(.cycle) eol=\(.eol)"'
   done
   ```

   Confirm any date that decides the verdict on the maker's own site.

4. Include the frameworks. Rails, Django, Laravel, Next.js and Angular all publish support dates.

5. Compare local, CI and production versions. Note any difference in major version.

6. Ask about machines outside the repo: old virtual servers, a reporting box, a self-hosted tool.

## Evidence to capture

- A table: component, version in production, end-of-life date, days left.
- Components past their date, and whether they can be reached from the internet.
- Differences between local, CI and production.
- Upgrade plans, with owner and date.

## Verdict

- **Pass**: Everything in production still gets security fixes, and anything within six months of its end has a dated plan.
- **Partial**: Everything is supported today, but something ends within six months with no plan, or production versions could not be confirmed.
- **Fail**: Any production runtime, framework, database or operating system is past its end of life with no paid extended support.

## How to fix

1. Upgrade what is exposed to the internet first, then the database.
2. Move one major version at a time. Change local and CI first, then staging, then production.
3. For a database, restore a recent backup to a test instance, upgrade that, and run the test suite and your slowest queries on it.
4. Choose versions with long-term support. For Node.js, use an active LTS release in production.
5. Put each end date in the team calendar with a reminder six months before.
6. Add the check to CI or a monthly job that reads the version files and compares them with the dates.

## Exceptions

- Paid extended support is a valid bridge. Record its end date and its cost.
- Some Linux distributions keep patching older packages after the original project stops. Record which vendor supplies the fixes.

## Ask the human

- "Are there servers or tools that are not in this repo? What do they run?"
- "Has a cloud provider emailed you about a forced upgrade or extended support fees?"

## References

- [endoflife.date](https://endoflife.date)
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases)
