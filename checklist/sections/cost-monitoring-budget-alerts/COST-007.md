---
id: COST-007
title: A failed payment cannot take production down
question: "Your company card expires next month. Which services go dark?"
summary: Critical vendors are paid from a company-owned account with a backup payment method. Billing notices reach more than one person, and card expiry and renewal dates are tracked.
severity: critical
stage: foundation
scope: org
applies_when: []
automation: manual
evidence: [saas, cloud, human]
effort: s
group: Payment continuity
related: [COST-003, DNS-002, DNS-003, IAM-005]
origin: added
---

## Why it matters

The bank replaces the company card after a fraud alert. Six vendors try to charge the old one. Their warnings go to an engineer who left in spring. Two weeks later the hosting provider suspends the account, and the app is offline for a reason no monitoring tool can explain.

The data can be at risk as well. Many providers delete the contents of suspended accounts after a set period.

IAM-005 checks who owns critical accounts. This item checks that they keep getting paid.

## What good looks like

- Hosting, database, DNS, domains, email and payment accounts belong to the company, never to one person.
- Each critical vendor has a backup payment method, or pays by invoice.
- Billing notices go to a shared address read by at least two people.
- Card expiry dates and annual renewals are in a calendar with a reminder.
- At least two current staff can sign in and change the payment method.
- The plan for a replaced card is a list of the vendors to update.

## How to verify

1. List the vendors that would cause an outage if they stopped today. Use the inventory from COST-003 and the app's dependency list.

2. For each one, open the billing page with the account owner. Do not record card numbers. Record:

   - who owns the account
   - which kind of payment method is used and when it expires
   - whether there is a backup method
   - which address receives billing notices

3. Check that each billing address works and is read by current staff. Ask someone to find the latest invoice email from two of the vendors.

4. Look for past warnings. Search the shared mailbox for "payment failed", "past due", "action required" and "suspended" over the last 12 months.

5. Ask a second person to show that they can reach the billing page of the hosting provider without help.

6. Look up what the hosting and database providers do after a missed payment. Note the number of days before suspension and before deletion.

## Evidence to capture

- A table of critical vendors: account owner, payment type, expiry month, backup, notice address.
- Accounts owned by one person or paid with a personal card.
- Failed payment notices from the last year and how long each took to fix.
- Days until suspension for hosting and database.

## Verdict

- **Pass**: Every critical vendor is company-owned, has a backup method or invoice billing, and sends notices to a shared address that two people read.
- **Partial**: Accounts are company-owned and notices are shared, but some critical vendors have no backup method.
- **Fail**: A critical vendor depends on a personal account or card, notices go to one person or someone who left, or a missed payment caused an outage in the last year with no change since.

## How to fix

1. Create `billing@` as a group with at least two members. Set it as the billing contact everywhere.
2. Move accounts from personal emails to company ones. Start with the domain registrar and hosting.
3. Add a second card from a different bank to each critical vendor.
4. Ask for invoice billing on the largest accounts.
5. Add card expiry and renewal dates to the calendar, with reminders at 45 and 10 days.
6. Keep a "card replaced" checklist with a link to each billing page.

Fix the hosting, database and DNS accounts today. The rest can follow this month.

## Exceptions

- Vendors billed through a cloud marketplace depend on the cloud account's payment method. Check that one well.
- Tools that would only slow the team down, such as a design app, do not need a backup method.

## Ask the human

- "Which vendors are on a personal card or a founder's personal email?"
- "Has a card failure or missed renewal ever caused a problem? What changed afterwards?"
