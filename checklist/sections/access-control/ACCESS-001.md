---
id: ACCESS-001
title: Tiered access model is documented and approved
question: "Who approved your current production access list?"
summary: A written list says who can reach data and logs in production, staging and dev, a named person approved it, and the real permissions match it.
severity: critical
stage: growth
scope: [org, project]
applies_when: []
automation: assisted
evidence: [cloud, github, repo, human]
effort: m
group: Tiered access
related: [ACCESS-002, ACCESS-003, DB-004, ADM-002, SECRET-006]
origin: rodric
source: voice-note-07
---

## Why it matters

Access only ever grows. Someone needs production for one afternoon, gets it, and still has it two years later. Nobody decided that they should. Nobody decided anything.

Without a written list you cannot spot the mistake, because there is nothing to compare against. When a customer or an auditor asks who can see their data, the honest answer is "we would have to check".

## What good looks like

- One document lists the tiers: production, staging and dev.
- For each tier it covers the database, logs, cloud console and secrets, and names people or groups.
- Production is the shortest list. Staging has more people. Dev has the most.
- A named person approved it, with a date.
- Access is granted to groups, so the list and the system can be compared.
- The real permissions match the document.

## How to verify

1. Find the document.

   ```bash
   git ls-files '*.md' | xargs grep -liE "access (control|policy|matrix|list|tier)|who has access" 2>/dev/null
   ```

   It may live in a wiki. Ask. Record the approver and the date.

2. Get the real list for each environment. In Google Cloud:

   ```bash
   for p in "$PROD_PROJECT" "$STAGING_PROJECT" "$DEV_PROJECT"; do
     echo "== $p"
     gcloud projects get-ancestors-iam-policy "$p" --format=json \
       | jq -r '.[].policy.bindings[]? | .role as $r | .members[] | "\(.) \($r)"' | sort -u
   done
   ```

   This includes roles inherited from the folder and organisation, which the project view hides.

   In AWS, run this in each account. If you use IAM Identity Center, read the account assignments there too.

   ```bash
   aws iam get-account-authorization-details --filter User Role Group \
     | jq '{users: [.UserDetailList[].UserName], roles: [.RoleDetailList[].RoleName]}'
   ```

3. Expand the groups. A single binding to `engineering@` can be forty people.

4. List the login users of each database.

   ```sql
   SELECT rolname, rolsuper, rolcreatedb FROM pg_roles WHERE rolcanlogin;   -- Postgres
   SELECT user, host FROM mysql.user;                                       -- MySQL
   ```

5. List who can change the code and the pipeline. Anyone who can deploy to production can usually read its data.

   ```bash
   gh api --paginate "repos/$OWNER/$REPO/collaborators" --jq '.[] | "\(.login) \(.role_name)"'
   ```

6. Count the distinct people per tier. Then compare each name with the document, in both directions.

## Evidence to capture

- Where the document is, who approved it, and when.
- Number of people per tier for database, logs, console and secrets.
- People with access who are not in the document.
- Service accounts nobody can explain.

## Verdict

- **Pass**: The list is written and approved, production is the smallest tier, and the real permissions match.
- **Partial**: Access is clearly tiered in practice, but the document is missing an approval, is out of date, or differs for a few named people.
- **Fail**: There is no document, everyone has the same access everywhere, or more people can reach production than staging.

## How to fix

Export what exists today and turn it into a table. That is your first draft.

| Tier | Database | Logs | Console | Approved by |
|---|---|---|---|---|
| Production | ops-prod (2) | ops-prod (2) | ops-prod (2) | CTO, date |
| Staging | engineers (6) | engineers (6) | leads (3) | CTO, date |
| Dev | everyone (12) | everyone (12) | engineers (6) | CTO, date |

Remove the surprises. Create one group per tier, grant roles to the groups, and delete the grants to individuals. Have the CTO approve the table. Manage the groups in Terraform if you can, so each change is a pull request with an approver.

## Exceptions

- A founding team of two or three may all have production access. Write that down and set the headcount at which it changes.
- An emergency account is fine if its use raises an alert.

## Ask the human

- "Where is it written down who has access to production, and who signed it off?"
- "`[name]` has `[role]` in production and is not on the list. Should they?"
- "I cannot query your cloud IAM. Can you run these commands and share the output?"
