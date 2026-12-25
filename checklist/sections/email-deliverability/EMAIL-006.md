---
id: EMAIL-006
title: Every transactional email is under your control and logged
question: "Can you prove a specific user received a specific email last month?"
summary: Transactional email goes through a dedicated provider you control, where you can look up any message by recipient and see whether it was delivered, bounced, opened or clicked.
severity: critical
stage: foundation
scope: [org, project]
applies_when: [email-sending]
automation: assisted
evidence: [repo, saas, runtime]
effort: m
group: Logging
related: [EMAIL-003, EMAIL-007, EMAIL-008, RES-001, ERR-002]
origin: rodric
source: voice-note-12
---

## Why it matters

A customer says the password reset never came. With logs, support answers in thirty seconds: the message bounced because the address has a typo. Without logs, an engineer spends an afternoon guessing and the customer leaves.

You should be able to know about every email that leaves your domain. Bounces matter most. If you keep sending to dead addresses, mailbox providers mark you as a spammer, and then mail to your good customers fails as well.

## What good looks like

- One provider, such as Postmark, SendGrid, Mailgun, Resend or SES, sends all transactional mail.
- The company owns the account, and support can search it.
- Each message shows recipient, template, time, delivery status and bounce reason.
- Opens and clicks are tracked, with written exceptions.
- Bounces and complaints stop further sending to that address.
- A failed send raises an error. It is never swallowed.

## How to verify

1. Find every place the code sends mail. More than one path is a finding.

   ```bash
   grep -rnE "sendMail|sendEmail|send_mail|sgMail|postmark|mailgun|resend\.emails|SendEmailCommand|ActionMailer|Mail::|smtplib|net/smtp" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.rb" --include="*.php" --include="*.go" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -40
   grep -nE "^(SMTP|MAIL|EMAIL|SENDGRID|POSTMARK|MAILGUN|RESEND|SES)" .env.example 2>/dev/null
   ```

2. Read the send function. Check what happens when the provider returns an error or times out. Is it retried, logged and reported?

3. Ask for a real lookup. Pick a user who signed up in the last week, and have someone find their welcome email in the dashboard. Time it.

4. Check bounce handling. Look for a webhook endpoint for bounces and complaints, or confirm that the provider has a suppression list turned on.

   ```bash
   grep -rniE "bounce|complaint|suppress" --include="*.ts" --include="*.js" --include="*.py" \
     --include="*.rb" --include="*.php" --include="*.go" --exclude-dir=node_modules --exclude-dir=vendor . | head
   ```

5. With permission, send one message to the provider's bounce test address. SES has `bounce@simulator.amazonses.com`. See that it shows up as a bounce.

6. Note the bounce rate for the last 30 days. Above 2 percent needs a reason.

## Evidence to capture

- The provider, and the code path or paths that send.
- How long the lookup took, and which fields it showed. Mask the recipient address.
- Bounce rate and how bounces are handled.
- Which emails have open or click tracking off, and why.

## Verdict

- **Pass**: All transactional mail goes through a provider you control, a chosen message was found with its status, bounces are handled, and send errors are reported.
- **Partial**: Messages can be found, but opens and clicks are off with no written reason, support has no access, or one minor path sends mail another way.
- **Fail**: Mail goes out through raw SMTP with no log, nobody can look up a message, or bounces are invisible.

## How to fix

1. Pick one provider. Postmark is a strong default for transactional mail.
2. Put one `sendEmail()` function in the code and route everything through it. Pass the template name and user id as metadata, so you can search by them.
3. Send from a background job with retries, and report the final failure to your error tracker.
4. Turn on bounce and complaint webhooks, and mark the address on the user record.
5. Give support read access to the dashboard.

## Exceptions

- Turn click tracking off for password reset, magic link and 2FA emails. It rewrites the link and passes the token through another server.
- Apple Mail loads images in advance, so open rates read too high. Use them for trends, not as proof that a person read the message.

## Ask the human

- "Which tools send transactional email outside the main codebase, such as billing or scheduling?"
- "When a customer says an email never arrived, what does support do?"
