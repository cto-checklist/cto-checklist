---
id: GDPR-007
title: Consent decisions are stored and can be proven
question: "Can you prove a specific user consented in 2023?"
summary: Each consent choice is stored outside the browser with who, when, which purposes and which version of the text was shown. You can pull up the record for one person.
severity: critical
stage: foundation
scope: project
applies_when: [personal-data, eu-users]
automation: assisted
evidence: [repo, runtime, saas, human]
effort: m
group: Consent management
related: [GDPR-006, GDPR-008, GDPR-009, EMAIL-007]
origin: expanded
---

## Why it matters

When you rely on consent, the GDPR expects you to be able to show that it was given. Ask your lawyer whether you rely on consent, and what counts as proof. A cookie in the visitor's own browser proves nothing. It disappears when they clear their history, and you cannot read it when a complaint arrives.

The same record protects your marketing list. Without it, you cannot tell which subscribers agreed to receive email and which were imported from a spreadsheet. If you ever have to separate them, you lose the whole list.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- Consent is stored in your database or in the consent tool's records, as well as in the browser.
- Each record holds: a person or device reference, time, purposes accepted and refused, version of the wording, and where it was collected.
- Changes add a new record. History is never overwritten.
- Marketing email consent is recorded too, separately from cookie consent.
- You can look up one person's history in minutes.
- Records have a retention period.

## How to verify

1. Look for consent storage in the schema and code.

   ```bash
   grep -rniE "consent|opt[_-]?in|marketing[_-]?(accepted|allowed|permission)" \
     --include="*.sql" --include="*.prisma" --include="*.ts" --include="*.js" --include="*.py" \
     --include="*.rb" --include="*.php" --include="*.go" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -30
   ```

   A single boolean column such as `marketing_opt_in` records a state. It does not prove when or how the person agreed.

2. Accept only one category on a staging site. Watch the network tab. Confirm the choice is sent to a server, then find the stored record.

3. Change the choice. Confirm there are now two records, and the first one is unchanged.

4. If a consent tool stores the records, sign in and find the entry you just made. Tools usually identify a visitor by a consent id kept in the browser. Work out how you would link that id to a real person who complains.

5. Pick a real marketing subscriber from more than a year ago, with the owner's help. Ask for the proof of their consent.

6. Check that the version stored in the record points to wording you can still retrieve.

## Evidence to capture

- Where records are stored and which fields they hold.
- A redacted example from your test, before and after the change.
- Whether the older subscriber's proof was found, and how long it took.
- The retention period.

## Verdict

- **Pass**: Choices are stored server-side with person or device reference, time, purposes and wording version, history is kept, and you retrieved one on request.
- **Partial**: Records exist but miss a field such as the wording version, or the consent tool stores them and nobody has tried to retrieve one.
- **Fail**: Consent lives only in a browser cookie, only the latest state is kept, or you cannot show what a person agreed to.

## How to fix

Write an append-only record every time a choice is made.

```sql
create table consent_events (
  id            bigint generated always as identity primary key,
  subject_ref   text not null,        -- user id, or a random consent id for visitors
  purposes      jsonb not null,       -- {"analytics": true, "ads": false}
  text_version  text not null,        -- e.g. "banner-2026-03"
  source        text not null,        -- banner | signup | settings
  created_at    timestamptz not null default now()
);
```

When a visitor signs up, link their consent id to the new account. Keep the banner and form wording in version control so `text_version` always resolves to real text. If you use a consent tool, turn on its consent logging, then practise retrieving one record.

Collect only what you need as proof. A full IP address is more personal data to protect, so leave it out unless your lawyer wants it.

## Exceptions

- If you do not rely on consent for anything (no tracking, no marketing), mark this not applicable.
- Processing under another legal basis, such as a contract, does not need a consent record.

## Ask the human

- "Where did your marketing list come from? Do you hold proof of consent for the oldest entries?"
- "If a visitor disputes consent, how do you find their record?"

## References

- [GDPR Article 7(1), proof of consent](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
