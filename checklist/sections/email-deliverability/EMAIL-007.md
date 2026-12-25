---
id: EMAIL-007
title: Marketing email is logged down to the recipient
question: "What's your unsubscribe rate, and is it trending up?"
summary: Marketing email goes through a platform where you can see who each campaign was sent to, when, and its open, click, bounce and unsubscribe rates.
severity: recommended
stage: growth
scope: org
applies_when: [email-sending]
automation: assisted
evidence: [saas, repo, human]
effort: m
group: Logging
related: [EMAIL-006, EMAIL-008, EMAIL-009, GDPR-006]
origin: rodric
source: voice-note-12
---

## Why it matters

Someone sends a campaign to the wrong segment. The first question is who got it, and you need the answer within the hour. If the send came from a script or somebody's mail client, there is no answer.

The rates matter as much as the log. Falling opens and rising unsubscribes are the first sign that a list is worn out. If you look only when sales drop, mailbox providers have already begun to send you to spam, and that hits your receipts and password resets too.

## What good looks like

- All campaigns go out through one platform the company owns.
- For each campaign you can see the recipient list, send time and content.
- Open, click, bounce, complaint and unsubscribe rates are visible per campaign and over time.
- You can look up one person and see every campaign they received.
- Marketing uses a different sending subdomain or stream from transactional mail.
- Someone looks at the numbers after each send.

## How to verify

1. Find the platform, and any second one nobody mentioned.

   ```bash
   grep -rniE "mailchimp|klaviyo|hubspot|convertkit|activecampaign|brevo|sendinblue|customer\.io|customerio|iterable|loops" \
     --include="package.json" --include="requirements*.txt" --include="Gemfile" --include="composer.json" \
     --include=".env.example" --include="*.ts" --include="*.js" --exclude-dir=node_modules . | head -20
   ```

   DMARC reports (EMAIL-004) also show which platforms send as you.

2. Open the last campaign in the dashboard. Confirm that you can see its recipients, time and rates.

3. Pick one recipient and open their history.

4. Read the trend for the last six months: opens, clicks, unsubscribes and complaints. Ask who looked at it last.

5. Check the sending domain in the message headers. Compare it with the domain that transactional mail uses.

6. Ask whether anyone sends bulk mail another way, such as a sales tool, a script or a personal mailbox.

## Evidence to capture

- The platform or platforms in use.
- Rates for the last campaign and the six-month direction.
- Whether a single recipient's history was visible. Mask the address.
- The sending domain for marketing and for transactional mail.

## Verdict

- **Pass**: All marketing mail goes through a platform with recipient-level logs and rates, it is separate from transactional sending, and someone reviews results.
- **Partial**: Logs and rates exist but nobody reviews them, or marketing and transactional mail share one domain and stream.
- **Fail**: Bulk mail is sent with no log of who received it, or there are no engagement numbers.

## How to fix

1. Move every bulk send into one platform. Customer.io, Klaviyo, Mailchimp or an equivalent all do the job.
2. Authenticate a dedicated subdomain for it, such as `news.example.com`, with its own SPF and DKIM.
3. Close the other routes. Remove bulk scripts and tell sales which tool to use.
4. Add a short review after every campaign. Record opens, clicks, unsubscribes and complaints in one table.
5. Stop mailing people who have not opened or clicked in six months. The rates improve and so does delivery.

## Exceptions

- If the company sends no marketing email, mark this not applicable. Confirm it with marketing and sales, not only with engineering.

## Ask the human

- "Does anyone send bulk email outside this platform, including sales sequences?"
- "What was the unsubscribe rate of your last campaign, and the one before it?"
