---
id: GDPR-003
title: Privacy requests have a deadline and someone tracks it
question: "Deletion request arrives today. When is it done?"
summary: Deletion and data access requests are answered within one month of arrival. The deadline is written down, users are told about it, and open requests are tracked so none is forgotten.
severity: critical
stage: foundation
scope: org
applies_when: [personal-data, eu-users]
automation: assisted
evidence: [repo, saas, human]
effort: s
group: Right to be forgotten
related: [GDPR-001, GDPR-002, GDPR-005]
origin: expanded
---

## Why it matters

The clock starts when the request arrives, even if it lands in a shared inbox that nobody reads in August. Under the GDPR the general limit is one month. Ask your lawyer whether a different deadline applies to you. A missed deadline is an easy complaint to file and a hard one to defend, because the dates speak for themselves.

You may extend by two further months for complex or numerous requests. You still have to tell the person within the first month, and give the reason.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- A target is written down. 30 days is the usual outer limit, and an internal target of 14 days leaves room for problems.
- The target covers every privacy request: deletion, access, export and correction.
- Users are told the timeline in the privacy policy or in the confirmation they receive.
- Every open request has a due date and an owner.
- Something reminds the owner before the due date.
- Staff who read support and social inboxes know how to recognise a request and where to send it.

## How to verify

1. Look for a stated timeline in the docs and the privacy policy.

   ```bash
   grep -rniE "(30|thirty) days|one month|within a month" \
     --include="*.md" --include="*.mdx" --include="*.html" --include="*.tsx" \
     --exclude-dir=node_modules . | grep -iE "privacy|delet|eras|request|data" | head -20
   ```

2. Look for deadline handling in the code, such as a `due_at` field and a job that alerts on overdue requests.

   ```bash
   grep -rnE "due_at|dueAt|deadline|overdue" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" \
     --include="*.go" --include="*.sql" --exclude-dir=node_modules --exclude-dir=vendor . | head -20
   ```

3. Get the last ten requests from the audit trail (GDPR-002) or the ticket system. For each one, calculate the days between arrival and completion.

   ```sql
   select id, requested_at, completed_at,
          coalesce(completed_at, now()) - requested_at as elapsed
   from deletion_requests
   order by requested_at desc
   limit 10;
   ```

4. Check that any request over one month has a record of an extension notice sent within the first month.

5. Ask the owner how they would find out that a request is five days from its deadline. "I would remember" is a gap.

## Evidence to capture

- The written target and where users can read it.
- Elapsed days for the last ten requests, or for all of them if there are fewer.
- Open requests, their age and their owner.
- The reminder mechanism.

## Verdict

- **Pass**: A deadline of one month or less is documented and shared with users, open requests are tracked with a reminder, and recent requests met it or were validly extended.
- **Partial**: The deadline is documented but nothing reminds the owner, or it is not communicated to users. Recent requests were still on time.
- **Fail**: No deadline is defined, nobody tracks open requests, or a recent request ran past one month without an extension notice.

## How to fix

1. Write the target in the runbook: acknowledge within 3 days, complete within 14, never exceed one month.
2. Set up one address, for example `privacy@`, that creates a ticket with a due date.
3. Add the timeline to the privacy policy and to the automatic reply.
4. Schedule a daily check that alerts on open requests older than 20 days.
5. Tell support what a request looks like. People rarely use the word "GDPR". "Please remove my account" is enough.

## Exceptions

- With no EU, EEA or UK users this item does not apply. Other laws set their own limits, so confirm the ones for your markets.
- If you process the data on behalf of a business customer, the customer answers the person. Your contract should say how fast you help them.

## Ask the human

- "What is your committed time to complete a deletion or access request?"
- "Has any request in the last year gone past one month? What happened?"
- "Which inboxes could a request arrive in, and who reads them?"

## References

- [GDPR Article 12(3), time limits](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
