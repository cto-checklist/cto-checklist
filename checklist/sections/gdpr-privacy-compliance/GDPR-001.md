---
id: GDPR-001
title: Users can get their personal data deleted
question: "Could a user delete their data right now, today?"
summary: Users have a clear way to ask for deletion, either a button in the app or a published request address. The internal steps are written down, have an owner, and really remove or anonymise the data.
severity: critical
stage: foundation
scope: [org, project]
applies_when: [personal-data]
automation: assisted
evidence: [repo, runtime, human]
effort: m
group: Right to be forgotten
related: [GDPR-002, GDPR-003, GDPR-004, RET-001, RET-004, RET-005]
origin: expanded
---

## Why it matters

The first deletion request usually arrives in a support inbox. Nobody knows who handles it. An engineer writes a one-off SQL script against production, misses three tables, and tells the user it is done. The user then gets a marketing email and files a complaint.

EU and UK law gives people a right to have their data erased in many cases, and several US states have similar rules. Ask your lawyer whether they apply to your users. Apple also requires in-app account deletion for App Store apps that let people create an account. Building one tested path is cheaper than improvising each time.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- Users can delete their account in the app, or a published page tells them exactly where to send a request.
- A signed-in user can find that path without contacting support to ask where it is.
- The internal steps are written down, including how to confirm the requester's identity.
- A named person or role owns the process.
- Personal data ends up erased or irreversibly anonymised. A `deleted_at` flag alone does not count as deletion.
- Data kept for a legal reason, such as invoices, is listed with the reason.

## How to verify

1. Find the deletion path in the code.

   ```bash
   grep -rniE "(delete|close|erase|remove|purge|anonymi[sz]e)[_-]?(my)?[_-]?(account|user|customer|profile)" \
     --include="*.ts" --include="*.tsx" --include="*.js" --include="*.py" --include="*.go" \
     --include="*.rb" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -40
   ```

2. Find the written process and the user-facing instructions.

   ```bash
   grep -rniE "erasure|deletion request|delete (your|my) (account|data)|right to be forgotten" \
     --include="*.md" --include="*.mdx" --include="*.html" \
     --exclude-dir=node_modules . | head -20
   ```

3. Read the handler. Work out which tables it touches and whether it erases, anonymises or only sets a flag. If it sets a flag, find the job that removes the data later.

4. Run it locally or in staging. Create a test user with a unique email, add some activity, then delete the account through the real path. Never do this in production.

5. Search the database for the test user afterwards. For PostgreSQL, dump the data and look for the email:

   ```bash
   pg_dump --data-only "$TEST_DATABASE_URL" | grep -c "$TEST_EMAIL"
   ```

   The count should be 0 once any grace period has passed. Explain every remaining row. Search for the test user's internal id as well, because some tables hold personal data without an email.

6. If deletion is handled by request, ask to see the written steps and walk through the last real request with its owner.

## Evidence to capture

- How a user starts a deletion: screen, URL, form or email address.
- The file that performs it, and whether it erases, anonymises or flags.
- The number of rows still holding the test user's data after deletion.
- The location of the written process and the name of its owner.

## Verdict

- **Pass**: Users have a clear path, the process is written and owned, and a test deletion removed or anonymised the personal data apart from documented legal exceptions.
- **Partial**: The path works but the internal steps are not written down, or a few tables are missed, or you could not run a test deletion.
- **Fail**: There is no way to request deletion, the answer is "we would figure it out", or deletion only hides the account and the personal data stays forever.

## How to fix

Start with a published request address and a one-page runbook. That can be done today. Then build self-service deletion:

1. The user confirms with their password or a fresh sign-in.
2. The app disables the account at once and records the request (GDPR-002).
3. A background job runs after a short grace period, for example 14 days.
4. The job deletes or anonymises each table, then calls each outside service (GDPR-004).

Soft deletes and erasure work together. Use the soft delete for the grace period, then have the job hard delete or anonymise the personal fields. Keep order and invoice rows that the law requires, and strip the personal fields you do not need.

## Exceptions

- Records you must keep by law, such as invoices, may stay for the required period. Write down the law and the period.
- A business product may process data on behalf of its customers. In that case the customer decides, and you need a way to act on the customer's instruction.

## Ask the human

- "How does a user ask you to delete their data today, and who does the work?"
- "Which records do you keep after a deletion, and for what legal reason?"

## References

- [GDPR Article 17, right to erasure](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [Apple: offering account deletion in your app](https://developer.apple.com/support/offering-account-deletion-in-your-app/)
