---
id: EMAIL-005
title: Inbox placement is tested regularly with fresh accounts
question: "When did you last check if your emails hit Gmail's spam folder?"
summary: At least once a quarter you send your real emails to new Gmail and Outlook accounts, record where they land, and check them with a spam scoring tool.
severity: recommended
stage: growth
scope: org
applies_when: [email-sending]
automation: assisted
evidence: [saas, repo, human]
effort: s
group: Deliverability
related: [EMAIL-002, EMAIL-003, EMAIL-004, EMAIL-006, EMAIL-009]
origin: rodric
source: voice-note-12
---

## Why it matters

"Delivered" in your provider's dashboard means that the other server accepted the message. It does not mean inbox. A password reset in the spam folder counts as delivered, and the customer who never saw it counts as churn.

Your own inbox is a bad test. You have opened these emails for years, so the filter has learned that you like them. A fresh account has no history. It sees what a new customer sees.

## What good looks like

- A written routine runs at least every quarter, and after any change of provider, domain or template.
- Tests use fresh accounts on at least Gmail and Outlook.
- Real templates are tested: signup, password reset, receipt, and a campaign.
- A spam scoring tool such as SpamAssassin or mail-tester.com checks the same templates.
- Results are recorded, so you can see a drop.

## How to verify

1. Ask for the last test results. Look for a date, the accounts used, and where each message landed: inbox, promotions or spam.

2. Look for automation or a documented routine.

   ```bash
   grep -rniE "mail-tester|spamassassin|spamc|glockapps|inbox placement|deliverability" \
     --include="*.md" --include="*.yml" --include="*.yaml" --include="*.json" --include="*.sh" \
     --exclude-dir=node_modules .
   ```

3. With permission, run a test now. Ask someone to create one new Gmail and one new Outlook account. Trigger a real signup and a real password reset on staging or production to those addresses. Staging must use the same sending domain, or the result says nothing about production.

4. Note the folder for each message. In Gmail, "Show original" gives the SPF, DKIM and DMARC results.

5. Score one template. Send it to the address that mail-tester.com shows you, or run SpamAssassin locally on a saved message.

   ```bash
   spamassassin -t < message.eml | tail -40
   ```

6. Check the domain in Google Postmaster Tools, if it is set up. Read the spam rate.

## Evidence to capture

- Date and result of the last recorded test.
- The folder for each template and provider in today's test.
- The spam score and the main deductions.
- The spam rate from Postmaster Tools.

## Verdict

- **Pass**: A test with fresh Gmail and Outlook accounts was recorded in the last three months, a scoring tool is in use, and transactional mail reached the inbox.
- **Partial**: Tests happen but with old accounts, only one provider, or no fixed schedule. Also partial when only marketing mail lands in promotions and nobody has looked at it.
- **Fail**: Nobody has tested since launch, or today's test puts a transactional email in spam.

## How to fix

1. Set up Google Postmaster Tools for your sending domain. It is free and needs one DNS record.
2. Create a quarterly task: two new accounts, four templates, one table of results.
3. If mail lands in spam, check in this order: authentication (EMAIL-002 to EMAIL-004), complaint rate (EMAIL-009), sending to old or bought lists, then content.
4. Send marketing from a separate subdomain, so a bad campaign does not drag down password resets.
5. If volume grows, pay for an inbox placement service that tests many providers.

## Exceptions

- An internal tool that only mails your own staff can skip fresh accounts. Ask staff once whether messages arrive.

## Ask the human

- "Where did your signup email land the last time you tried with a brand new account?"
- "Do customers tell support that they never got an email? How often?"
