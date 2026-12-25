---
id: EMAIL-008
title: Email logs are kept for a period you chose
question: "How far back can you prove what emails you sent and to whom?"
summary: Transactional and marketing email logs have a written retention period, normally two weeks to one month, and the provider settings match it.
severity: recommended
stage: growth
scope: org
applies_when: [email-sending]
automation: assisted
evidence: [saas, human, repo]
effort: s
group: Logging
related: [EMAIL-006, EMAIL-007, MON-005, RET-005, GDPR-010]
origin: rodric
source: voice-note-12
---

## Why it matters

Both extremes hurt. Some providers keep message history for only a few days, so the evidence is gone before the customer complains. You find that out on the day you need it.

The other extreme is keeping everything forever. Email logs hold names, addresses and often the message body. That is a growing pile of personal data with no use, and it makes any breach or deletion request worse. Two weeks to a month covers nearly every support question.

## What good looks like

- A written period exists for transactional logs and for marketing logs.
- The default is between two weeks and one month. Anything else has a reason.
- The provider's real setting matches the written period.
- Copies of the logs, such as webhook events in your own database, follow the same rule.
- Support knows how far back they can look.

## How to verify

1. Ask for the written policy. Search the docs.

   ```bash
   grep -rniE "retention|retain|keep.*(logs|days)" --include="*.md" --exclude-dir=node_modules . | grep -iE "mail|log" | head
   ```

2. Read the setting in each provider's dashboard. Retention often depends on the plan, so check the plan as well.

3. Test it. Search for a message from just inside the period and one from just outside. The first must be there and the second must be gone.

4. Look for copies. Webhook handlers often write every event to a table that nobody cleans.

   ```bash
   grep -rniE "email_?(logs?|events?|messages?)" --include="*.sql" --include="*.prisma" --include="*.ts" \
     --include="*.py" --include="*.rb" --include="*.php" --exclude-dir=node_modules --exclude-dir=vendor . | head
   ```

   If there is such a table, find its oldest row and the job that deletes old ones.

5. Ask whether any rule requires longer storage, such as proof of a legal or financial notice.

## Evidence to capture

- The written period for each type of log.
- The provider's actual setting and plan.
- The dates of the oldest message found in each place.
- The reason, if the period is outside two weeks to one month.

## Verdict

- **Pass**: Both periods are written down, the oldest records match them, and any copies are cleaned on the same schedule.
- **Partial**: The period is sensible but came from the provider's default and nobody chose it. Also partial when the provider is right and a copy in your database is never cleaned.
- **Fail**: Nobody knows how long logs are kept, they are kept forever with no reason, or they vanish in less than two weeks without anyone having decided that.

## How to fix

1. Decide. Thirty days for both types is a good default.
2. Set it in each provider. If the plan keeps less than you need, store the events yourself: recipient, template, status and time. Leave out the body.
3. Add a scheduled job that deletes rows past the limit.
4. Write one line in the data retention document (see the data retention section) and tell support.

## Exceptions

- Regulated messages, such as contract changes or account closure notices, may need years. Store proof of those separately and keep the general log short.
- Marketing consent records are not email logs. Keep them for as long as the consent rules require (GDPR-007).

## Ask the human

- "Is thirty days of email history enough for support, or have you needed more?"
- "Does any contract or regulator require proof that a message was sent?"
