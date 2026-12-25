---
id: EMAIL-002
title: SPF lists exactly the services that send as you
question: "Could someone send email as you@yourdomain.com right now?"
summary: Every sending domain has one valid SPF record that names only the services you use, stays under ten DNS lookups, and ends in -all or a documented ~all.
severity: critical
stage: foundation
scope: org
applies_when: [email-sending]
automation: assisted
evidence: [dns, human]
effort: s
group: Authentication
related: [EMAIL-001, EMAIL-003, EMAIL-004]
origin: rodric
source: voice-note-12
---

## Why it matters

SPF is the public list of servers allowed to send mail for your domain. Without it, receivers have no way to tell your invoice from a criminal's copy of it, and your real mail starts to look suspicious too.

It breaks quietly. Someone connects a new CRM, forgets the record, and its mail goes to spam. Or the record grows until it needs more than ten DNS lookups. At that point receivers treat it as an error and SPF fails for everyone, including you.

## What good looks like

- Each domain and subdomain that sends mail has exactly one `v=spf1` record.
- Every service in it is one you use today.
- It needs ten DNS lookups or fewer.
- It ends in `-all`. Ending in `~all` is acceptable when DMARC is enforcing (EMAIL-004) or during a dated rollout.
- Domains that never send publish `v=spf1 -all`.

## How to verify

1. Read the record on the root and on every sending subdomain.

   ```bash
   for d in $DOMAINS; do echo "== $d"; dig +short TXT "$d" | grep -i "v=spf1"; done
   ```

   Two SPF records on one name is an error, not a backup.

2. Check the ending. `-all` rejects others, `~all` marks them as suspicious, `?all` says nothing, and `+all` lets anyone send as you.

3. Count lookups. Each `include`, `a`, `mx`, `ptr`, `exists` and `redirect` costs one, and nested includes count too. Follow them by hand or use an SPF checker.

   ```bash
   dig +short TXT "$INCLUDED_DOMAIN" | grep "v=spf1"
   ```

4. Compare the record with the real senders. Collect them from the code, from DMARC reports, and from people.

   ```bash
   grep -rniE "sendgrid|mailgun|postmark|resend|sparkpost|mandrill|amazonses|ses\." \
     --include="package.json" --include="requirements*.txt" --include="Gemfile" --include="composer.json" \
     --include="go.mod" --include=".env.example" --exclude-dir=node_modules .
   ```

5. Send a message from each service to a mailbox you control. Open the original and read `Authentication-Results`. You want `spf=pass`. Then check that the `Return-Path` domain is yours, because DMARC needs that match.

## Evidence to capture

- The SPF record per sending domain.
- The lookup count.
- Senders in the record and not in use, and senders in use and not in the record.
- The `Authentication-Results` line for each service.

## Verdict

- **Pass**: One valid record per sending domain, ten lookups or fewer, all real senders covered, ending in `-all`, or in `~all` with DMARC at quarantine or reject.
- **Partial**: The record is valid and complete, but ends in `~all` with no DMARC enforcement and no date to change it, or it lists services you no longer use.
- **Fail**: A sending domain has no SPF record, has two, has a syntax error, needs more than ten lookups, or ends in `+all` or `?all`.

## How to fix

1. List your senders and build one record.

   ```text
   example.com.  TXT  "v=spf1 include:_spf.google.com include:sendgrid.net -all"
   ```

2. Start with `~all`, watch DMARC reports for two to four weeks, then move to `-all`.
3. Too many lookups? Remove old services first. Then give bulk senders their own subdomain, such as `mail.example.com`, with its own record.
4. Add `v=spf1 -all` to every domain that sends nothing.

## Exceptions

- Some providers use their own return address and rely on DKIM for alignment. SPF on your domain does nothing for them. Leave them out if DKIM passes, and write it down.

## Ask the human

- "Which tools send email as your domain, including support, billing and HR tools?"
- "The record ends in `~all`. Is that a rollout step, and when will it change?"
