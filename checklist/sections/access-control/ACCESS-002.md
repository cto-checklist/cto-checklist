---
id: ACCESS-002
title: Production access is minimal
question: "How many people can query your production database right now?"
summary: One or two people can read production logs, only specific people can reach the production database, and each has a written reason.
severity: critical
stage: foundation
scope: [org, project]
applies_when: []
automation: assisted
evidence: [cloud, saas, runtime, human]
effort: m
group: Production access
related: [ACCESS-001, ACCESS-003, ACCESS-004, DB-008, DB-009, SECRET-006]
origin: rodric
source: voice-note-07
---

## Why it matters

Every person who can read production is one stolen laptop away from a breach. With two people, that is a small risk you can manage. With twenty, it is a matter of time.

Logs get forgotten. People lock down the database and leave the log tool open to the company. The logs hold emails, IP addresses, request bodies and sometimes tokens, so they are a second copy of the same data.

## What good looks like

- One or two people can read production logs.
- Only specific, named people can query the production database, and it takes a deliberate step to get in.
- The default for people is a read-only database user.
- Everyone on the list has a written reason that is still true.
- Service accounts have only the access their job needs.
- Everyone else gets what they need from staging, the admin panel, or an error tracker with personal data removed.

## How to verify

1. List who can read production logs. In Google Cloud:

   ```bash
   gcloud projects get-ancestors-iam-policy "$PROD_PROJECT" --format=json \
     | jq -r '.[].policy.bindings[]?
         | select(.role | test("^roles/(owner|editor|viewer|logging\\.(admin|viewer|privateLogViewer|viewAccessor))$"))
         | .role as $r | .members[] | "\(.) \($r)"' | sort -u
   ```

   The basic Viewer role can read most logs. It is the one people forget. Custom roles need a separate look.

   In AWS, find the principals that can call `logs:GetLogEvents`, `logs:FilterLogEvents` or `logs:StartQuery`. Test a specific one like this:

   ```bash
   aws iam simulate-principal-policy --policy-source-arn "$PRINCIPAL_ARN" \
     --action-names logs:FilterLogEvents logs:StartQuery \
     --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output table
   ```

2. List the members of every outside tool that receives production logs or errors. Count them the same way.

3. List who can reach the production database. Count all four routes: a database login, a cloud role that can connect, a role that can read the password from the secret manager, and a shell on a server or container that has the connection string.

4. Check the network path. From an ordinary internet connection, with permission:

   ```bash
   nc -vz -w 5 "$PROD_DB_HOST" 5432
   ```

   A connection means a leaked password is all an attacker needs.

5. Test it with a real person. Ask an engineer who should not have access to try opening production logs and the database. Both must refuse.

6. Ask for the reason behind each name. "They have always had it" is not a reason.

## Evidence to capture

- Count and names for production logs, database and infrastructure.
- The reason for each person.
- Tools outside the cloud account that hold production logs.
- Whether the database answers from the public internet.
- The result of the refusal test.

## Verdict

- **Pass**: One or two people read production logs, database access is limited to named people with a current reason, and an ordinary engineer is refused.
- **Partial**: Access is small and known, but reasons are not written, or one named route such as an error tool is wider than intended.
- **Fail**: Most of the team can read production data or logs, nobody can produce the list, or access has no reason behind it.

## How to fix

Remove access first and see who complains. Most people will not notice.

1. Replace Owner, Editor and Viewer on the production project with narrow roles on a small group.
2. Move the database to a private network. Reach it through Zero Trust or an identity-aware proxy.
3. Give the remaining people a read-only database user. Keep the admin password separate (see DB-009).
4. Cut the member list of the log and error tools.

Then remove the reasons people ask for access. Add the missing view to the admin panel (see ADM-001). Improve the error report so nobody needs the raw log.

## Exceptions

- A very small team may be over the count for now. Require the written reason and a date to look again.
- On-call engineers can hold access that switches on during an incident and expires by itself.
- Logs proven to hold no personal data or secrets can be shared more widely.

## Ask the human

- "Who can read production logs today, and what does each person use them for?"
- "When did someone last need the production database, and what for?"
