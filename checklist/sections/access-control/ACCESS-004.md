---
id: ACCESS-004
title: Reading production data leaves a trail with a name on it
question: "Can you tell who looked at a customer's record in the database last week?"
summary: When a person opens the production database or logs, a record outside their control shows who it was, when, and what they ran, because they connect as themselves.
severity: recommended
stage: growth
scope: [org, project]
applies_when: [personal-data]
automation: assisted
evidence: [cloud, runtime, human]
effort: m
group: Production access
related: [ACCESS-002, ADM-004, DB-004, IDS-003, MON-005]
origin: added
---

## Why it matters

Two people have production access and share one database login. A customer's data turns up somewhere it should not be. The log shows that `admin` ran a query. You cannot clear anyone, and you cannot tell the customer what was seen.

ADM-004 records what people do in the admin panel. This item covers the ones who go around it, straight to the database or the logs.

## What good looks like

- Each person connects as themselves, through a personal database user or an identity-based login.
- Connections and statements by people are recorded with name and time.
- The people being recorded cannot edit or delete the record.
- Reads of production logs are recorded too.
- The app's own user is separate, so human activity stands out.
- Someone reviews the record, or an alert fires on something unusual.

## How to verify

1. List the database login users and mark each one as app, person or shared. Any shared login used by people is a gap.

   ```sql
   SELECT rolname FROM pg_roles WHERE rolcanlogin;
   ```

2. Check what the database records.

   ```sql
   SHOW log_connections;
   SHOW log_statement;
   SHOW shared_preload_libraries;   -- look for pgaudit
   ```

   Managed databases have their own audit settings. Read those in the console.

3. Check whether reads of cloud logs and data are recorded. In Google Cloud, data access audit logs are off by default for most services.

   ```bash
   gcloud projects get-iam-policy "$PROD_PROJECT" --format=json | jq '.auditConfigs'
   ```

   In AWS, CloudTrail records calls to CloudWatch Logs. Check that a trail stores them in a bucket.

   ```bash
   aws cloudtrail describe-trails --query 'trailList[].[Name,S3BucketName,IsMultiRegionTrail]' --output table
   ```

4. Do a live trace. Ask someone with access to run one harmless query, such as `SELECT 1 AS audit_check`, and to open one log page. Find both in the record. Time it.

5. Ask who could delete that record. If it is the same person, it is not evidence.

## Evidence to capture

- Database logins, with shared ones marked.
- The audit settings that are on.
- The trace of the test query: name, time and statement.
- Where the record is stored, for how long, and who can delete it.

## Verdict

- **Pass**: The test query and the log read were both found with the person's name, and they could not have removed the record.
- **Partial**: Connections are recorded by name but statements are not, or log reads are not recorded, or the person could delete the record.
- **Fail**: People share a login, or there is no record of who connected.

## How to fix

Start with names. Give each person their own database user, or use IAM database login where your provider supports it. Change the shared password so the old way stops working.

Then record statements for people only. Recording the app's queries would bury you.

```sql
-- Postgres: log every statement this person runs, not the app's
ALTER ROLE alice SET log_statement = 'all';
```

Statement logs contain the values in the query. Keep them as private as the data.

Send the record to a separate project or account that production users cannot write to. A database access tool such as Teleport, or an equivalent, gives you names, approval and recording in one step.

## Exceptions

- If one person has access and connects rarely, a recorded connection with their name is enough.
- Automated jobs do not need statement logs. They need their own user.

## Ask the human

- "Do you each have your own database login, or is there a shared one?"
- "If I asked who read the users table last Tuesday, where would you look?"
