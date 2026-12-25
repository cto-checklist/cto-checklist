---
id: GDPR-011
title: Vendors that touch personal data are listed and under contract
question: "Which vendors touch your users' data, and what did they sign?"
summary: A complete list names every vendor that processes personal data, what they receive and where. Each has a data processing agreement in place, is disclosed to users, and was checked before it was added.
severity: critical
stage: foundation
scope: org
applies_when: [personal-data, eu-users]
automation: assisted
evidence: [repo, saas, human]
effort: m
group: Privacy documentation
related: [GDPR-004, GDPR-009, GDPR-010, COST-003, LLM-007]
origin: expanded
---

## Why it matters

Someone signs up for a new tool with a company card and pastes in an API key. From that day your users' names and emails flow to a company nobody vetted. When that company has a breach, you learn from the news that your customers are in it.

You stay responsible for data you hand to a vendor. The GDPR generally expects a contract with each one, called a data processing agreement or DPA. Ask your lawyer whether you need one with every vendor on your list. Most large vendors have one ready. The work is knowing which vendors you have.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- One list has every vendor that receives personal data: name, purpose, data types, storage region, contract link and internal owner.
- It includes tools used by support, sales and marketing, plus AI providers.
- Each vendor has a DPA accepted or signed.
- Data leaving the EU or UK has a transfer mechanism your lawyer has approved, such as an adequacy decision or standard contractual clauses.
- The privacy policy names the vendors or their categories.
- Adding a vendor needs a short check before any real data is sent.

## How to verify

1. Build a list from the code.

   ```bash
   # Hosts the code talks to
   grep -rhoE "https://[a-zA-Z0-9.-]+\.[a-z]{2,}" \
     --include="*.ts" --include="*.tsx" --include="*.js" --include="*.py" --include="*.go" \
     --include="*.rb" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | sort | uniq -c | sort -rn | head -40

   # Services configured through environment variables
   grep -hoE "^[A-Z0-9_]+(_KEY|_TOKEN|_SECRET|_DSN|_URL)" .env.example 2>/dev/null | sort -u
   ```

2. Add the third-party hosts seen in the browser during the GDPR-006 check.

3. Add the vendors that never touch code. Ask finance for the software subscriptions on the last two card statements, or use the tool inventory from COST-003.

4. Compare the combined list with the official one. Any vendor on yours and missing from theirs is a gap.

5. For each vendor, look for the DPA: a signed file, or a clause in terms the company has accepted. Record the date. A link to a vendor's DPA page does not show that anyone accepted it.

6. Read the integration code for the two vendors that receive the most. Check whether they get more than they need, for example full profiles sent to an analytics tool.

7. Ask how the last new vendor was approved, and look for the record.

## Evidence to capture

- The location of the vendor list and its last update.
- Counts: vendors found, vendors listed, vendors with a DPA.
- Vendors missing from the list or without a DPA, by name.
- The approval record for the most recent vendor.

## Verdict

- **Pass**: The list matches what you found, every vendor on it has a DPA, users are told about them, and new vendors go through a check.
- **Partial**: The list covers the main vendors and they have DPAs, but a few low-risk ones are missing, or there is no check for new ones.
- **Fail**: There is no list, a vendor that receives significant personal data has no DPA, or vendors are hidden from users.

## How to fix

1. Create the list from the steps above. An agent can do most of it.
2. Work through missing DPAs, starting with the vendor that holds the most data. Many large vendors include the DPA in their standard terms or offer it in account settings.
3. Cancel vendors you no longer use, and ask them to delete your data.
4. Send less. Pass an internal id where the tool does not need an email.
5. Add a five-question check for new vendors: what data, why, where stored, is there a DPA, how do we delete.

## Exceptions

- Some vendors, such as banks and certain payment services, act as independent controllers for part of their work. They need a different agreement. Record which role applies.
- A tool that never receives personal data does not belong on this list.

## Ask the human

- "Which tools do support, sales and marketing use that engineering may not know about?"
- "Do staff paste customer data into AI tools? Which ones, and on what plan?"

## References

- [GDPR Article 28, processors](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
