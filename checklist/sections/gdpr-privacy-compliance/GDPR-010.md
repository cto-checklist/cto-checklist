---
id: GDPR-010
title: Records of processing activities are maintained
question: "List every place you process user data. All of them."
summary: One document lists each activity that uses personal data, with its purpose, legal basis, data types, recipients, retention and security measures. It has an owner and was reviewed in the last 12 months.
severity: recommended
severity_note: Treat as critical if you handle health, biometric or other sensitive data, or if a regulator or enterprise customer is asking for it.
stage: foundation
scope: org
applies_when: [personal-data, eu-users]
automation: assisted
evidence: [repo, human]
effort: m
group: Privacy documentation
related: [GDPR-004, GDPR-009, GDPR-011, RET-005]
origin: expanded
---

## Why it matters

The regulator's first letter often asks for this document. So does the security questionnaire from a large customer. Teams that do not have it spend a stressful fortnight rebuilding it from memory, and the result does not match the privacy policy.

It is also the base for other work. You cannot delete, export or explain data you have not listed.

The EU calls it a record of processing activities, or ROPA. Many small companies assume they are exempt because they have fewer than 250 staff. The exemption does not cover processing that is more than occasional, and running an app with user accounts is not occasional.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- One table, with one row per activity, such as "account sign-up", "marketing email" or "fraud checks".
- Each row states: purpose, legal basis, whose data, which data, who receives it, transfers outside the EU or UK, retention period, and security measures.
- It covers staff and job applicants as well as users.
- It lists what you do on behalf of business customers separately, if you are a processor.
- It has an owner, a last reviewed date, and a review within 12 months.

## How to verify

1. Look for the document in the repo. It often lives in a shared drive or a compliance tool, so ask as well.

   ```bash
   grep -rliE "processing activit|article 30|\bropa\b|lawful basis|legal basis" \
     --include="*.md" --include="*.csv" --include="*.yaml" --include="*.yml" \
     --exclude-dir=node_modules . | head
   ```

2. Check the columns against the list above. Legal basis is useful for the privacy policy, so expect it here. Ask your lawyer whether the columns match what Article 30 asks of you.

3. Test it against reality. Pull the personal data fields from the schema.

   ```sql
   -- PostgreSQL or MySQL
   select table_name, column_name
   from information_schema.columns
   where column_name like '%email%' or column_name like '%phone%' or column_name like '%name%'
      or column_name like '%birth%' or column_name like '%address%' or column_name like '%ip%'
   order by table_name;
   ```

   Pick five of these fields. Each should trace back to a row in the record.

4. Pick the two most recent features that touch personal data. Confirm they were added.

5. Compare the retention periods in the record with what the system does. If it says "deleted after 24 months", find the job that does it.

6. Compare the recipients with the vendor list (GDPR-011) and the privacy policy (GDPR-009). The three should agree.

## Evidence to capture

- Location, owner and last reviewed date.
- Number of activities listed.
- The five sampled fields and whether each was covered.
- Retention periods that no job enforces.

## Verdict

- **Pass**: The record is complete for the sampled fields and recent features, has all the required columns and an owner, and was reviewed within 12 months.
- **Partial**: The record exists and covers the main activities, but misses named ones, lacks a column, or is overdue for review.
- **Fail**: There is no record, it was started and abandoned, or it describes a product that no longer matches yours.

## How to fix

Use a spreadsheet or a Markdown table. Fill one row per activity, starting with the features that touch the most people.

| Activity | Purpose | Legal basis | Data | Recipients | Transfers | Retention | Security |
|---|---|---|---|---|---|---|---|
| Account sign-up | Provide the service | Contract | email, name | hosting, email tool | US, with safeguards | life of account + 30 days | encrypted, access limited |
| Newsletter | Marketing | Consent | email | email tool | none | until withdrawn | access limited |

An agent can draft the rows from the schema, the integrations and the job schedule. A person must confirm purpose and legal basis. Merge it with the data map from GDPR-004 so there is one document to keep current.

## Exceptions

- Companies under 250 staff can be exempt when processing is occasional, low risk and involves no sensitive data. An app with user accounts rarely qualifies. The EU has proposed relaxing this rule, so check the current text.

## Ask the human

- "Do you keep a record of processing activities? Who updates it when a feature ships?"
- "Do you process any health, biometric, political or children's data?"

## References

- [GDPR Article 30, records of processing activities](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
