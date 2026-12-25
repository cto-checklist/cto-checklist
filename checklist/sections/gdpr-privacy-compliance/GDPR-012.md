---
id: GDPR-012
title: Every personal data leak gets a reporting decision within 72 hours
question: "Customer data leaked on Friday night. Who tells the regulator by Monday?"
summary: A written plan says who decides whether a leak must be reported, which authority to contact, and what to tell users. The team can reach that decision within 72 hours of finding out.
severity: critical
stage: foundation
scope: org
applies_when: [personal-data, eu-users]
automation: manual
evidence: [repo, human]
effort: s
group: Breach response
related: [GDPR-010, GDPR-011, IR-003, IR-009]
origin: added
---

## Why it matters

An engineer finds a public storage bucket on Friday evening and closes it. The team treats it as a bug that got fixed. Nobody asks whether customer files were downloaded. Weeks later a customer finds their file online, and the company has to explain why it said nothing.

Under the GDPR the general rule is 72 hours from becoming aware of a breach to notify the authority, unless it is unlikely to put people at risk. Ask your lawyer whether you must report, and to whom. The clock runs through weekends. Working out who to call and what to say takes longer than that if you start from zero.

IR-009 checks the technical response to an attack. This item checks the reporting decision and the breach log, including small leaks with no attacker.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- The incident runbook has a step that asks "was personal data involved?" for every security incident.
- One named person decides whether to report, with a named backup.
- The plan names the right supervisory authority and links to its reporting form.
- Draft messages exist for the authority, for affected users and for business customers.
- A breach log records every breach, including those you decided not to report, with the reasoning.
- Accidental loss and wrong-recipient emails count as breaches too.
- Logs are kept long enough to tell whose data was accessed.

## How to verify

1. Look for the plan.

   ```bash
   grep -rliE "data breach|breach notification|72[ -]hours?|supervisory authority" \
     --include="*.md" --include="*.mdx" --exclude-dir=node_modules . | head
   ```

2. Read it. Check for the decision maker, the backup, the authority, the reporting link and the message drafts.

3. Open the reporting link. Confirm it still works and belongs to the authority for the country where the company is established. Do not submit anything.

4. Ask to see the breach log. An empty log is fine if the team can explain how an entry would get there.

5. Run a 20-minute tabletop exercise with the named person. Use this case: "A support agent's laptop with an export of 4,000 customers was stolen on Friday at 18:00." Ask who is called, who decides, what is sent and by when.

6. Ask which logs would show whose records were read, and how far back they go.

## Evidence to capture

- The location of the plan, the decision maker and the backup.
- The authority named and whether the link works.
- The breach log, or its absence.
- Notes from the exercise, with the time each step would take.

## Verdict

- **Pass**: The plan names people, authority and messages, a breach log exists, and the exercise reached a clear decision inside 72 hours.
- **Partial**: The plan exists but has a named gap, such as no backup person or no draft messages, or it has never been exercised.
- **Fail**: There is no plan, nobody knows who decides, or a past breach was handled without considering notification.

## How to fix

Add one page to the incident runbook:

1. Contain the leak and preserve the logs.
2. Write down the time you became aware. The 72 hours start there.
3. Work out what data, how many people and how likely harm is.
4. The decision maker calls the lawyer and decides whether to report.
5. Report what you know. You can send further details later.
6. If the risk to people is high, tell them directly and in plain words.
7. Record the decision in the breach log.

Fill in names, phone numbers and the authority's link today. Run the exercise once a year.

## Exceptions

- If you only process data for business customers, your duty is to tell them without undue delay. Their contract may set a shorter limit, so list those limits in the plan.
- With no EU, EEA or UK users this item does not apply as written. Most other places have their own breach laws, so keep a plan for your markets.

## Ask the human

- "Who decides whether a leak gets reported, and who covers when they are on holiday?"
- "Do any customer contracts require you to report a breach within 24 or 48 hours?"

## References

- [GDPR Articles 33 and 34, breach notification](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
