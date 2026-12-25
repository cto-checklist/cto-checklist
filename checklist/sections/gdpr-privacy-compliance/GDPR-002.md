---
id: GDPR-002
title: Every deletion request leaves an audit trail
question: "Prove you deleted a user's data. Where's the log?"
summary: Each deletion request is recorded with who asked, when, what was deleted, who or what processed it, and when it finished. The record itself holds as little personal data as possible.
severity: recommended
stage: foundation
scope: [org, project]
applies_when: [personal-data]
automation: assisted
evidence: [repo, runtime, saas, human]
effort: s
group: Right to be forgotten
related: [GDPR-001, GDPR-003, GDPR-004, ADM-004]
origin: expanded
---

## Why it matters

A former user says you never deleted their data. You believe you did. Without a record, the only evidence is somebody's memory and server logs that expired after two weeks.

The record also has an engineering use. If you restore a database backup, deleted users come back. A list of completed deletions tells you which ones to delete again.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- Every request creates a record, whether it came from a button, an email or an admin.
- The record holds: request date, a reference to the person, how identity was confirmed, which systems were covered, who or what did the work, and the completion date.
- Failed and refused requests are recorded too, with the reason.
- The person is stored as an internal id or a keyed hash. The log does not keep the full profile it was meant to erase.
- The record survives the deletion of the user row.
- A retention period for these records is written down.

## How to verify

1. Look for a table, model or event that stores requests.

   ```bash
   grep -rniE "(deletion|erasure|gdpr|dsar|privacy)[_-]?(request|log|record|event|audit)" \
     --include="*.sql" --include="*.prisma" --include="*.ts" --include="*.js" --include="*.py" \
     --include="*.go" --include="*.rb" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -30
   ```

2. Read the schema. Compare its columns with the fields listed above. Check the foreign key to the user table. An `ON DELETE CASCADE` erases the proof together with the user.

3. Delete a test user locally or in staging, then read the record it produced. Confirm it has a completion date and lists the systems covered.

4. If requests are handled through a ticket system, ask for the last three deletion tickets. Check that each one shows the request, the work done and the date it closed.

5. Pick one completed request and ask the owner to produce its proof. Time how long it takes.

## Evidence to capture

- Where the records live: table, log or ticket queue.
- The fields each record contains, with one redacted example.
- The number of requests recorded in the last 12 months.
- The retention period, or "none defined".

## Verdict

- **Pass**: Every request is recorded with requester reference, dates, scope and processor, the record outlives the user, and you retrieved one on demand.
- **Partial**: Records exist but miss a field such as completion date or systems covered, or only one intake route is recorded.
- **Fail**: Deletions leave no record, the record is deleted with the user, or the proof depends on short-lived server logs.

## How to fix

Add one table and write to it from every deletion path.

```sql
create table deletion_requests (
  id              bigint generated always as identity primary key,
  subject_ref     text not null,          -- internal id or keyed hash, no email
  source          text not null,          -- self_service | support | admin
  requested_at    timestamptz not null default now(),
  due_at          timestamptz not null,
  completed_at    timestamptz,
  processed_by    text,                   -- job name or staff id
  systems         jsonb not null default '{}',  -- {"database":"done","crm":"done"}
  outcome         text                    -- completed | refused, with reason
);
```

Do not add a cascading foreign key to the user table. If you use tickets, a dedicated label and a short template with the same fields is enough.

## Exceptions

- If no request has ever arrived, there is nothing to sample. Judge the mechanism by running a test deletion.
- A very small company can use a spreadsheet, provided access to it is restricted and every request goes in.

## Ask the human

- "Show me the record of the last deletion you completed."
- "How long do you keep these records, and who decided that?"
