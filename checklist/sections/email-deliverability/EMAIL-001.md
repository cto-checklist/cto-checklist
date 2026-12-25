---
id: EMAIL-001
title: MX records are correct for every domain that receives mail
question: "Are you sure mail to your domain actually lands somewhere?"
summary: Every domain that should receive mail has MX records that point to your current mail provider, resolve, and accept a real message.
severity: critical
stage: foundation
scope: org
applies_when: []
automation: assisted
evidence: [dns, runtime, human]
effort: s
group: Authentication
related: [DNS-001, EMAIL-002, EMAIL-004]
origin: rodric
source: voice-note-12
---

## Why it matters

When MX records are wrong, nobody tells you. The sender gets a bounce hours or days later, and you see silence. Missing mail might be a customer's complaint, a legal notice, or the domain expiry warning you needed.

It also touches sending. If people cannot reply to your domain, or DMARC reports have nowhere to arrive, receivers trust you less and you lose the feedback that tells you why.

## What good looks like

- Each receiving domain has MX records for the provider you use today, and no leftovers from an old one.
- Every MX host resolves to an address and is not a CNAME.
- `postmaster@` and `abuse@` reach a person.
- Domains that must not receive mail say so with a null MX record.

## How to verify

1. Read the records for every domain in the inventory. The loops are written for `bash`.

   ```bash
   for d in $DOMAINS; do echo "== $d"; dig +short MX "$d" | sort -n; done
   ```

   Lower numbers are tried first. A single `0 .` means the domain accepts no mail.

2. Check that each host resolves.

   ```bash
   dig +short MX "$DOMAIN" | awk '{print $2}' | while read -r mx; do
     echo "$mx -> $(dig +short A "$mx" | head -1)"
   done
   ```

3. Check that it answers on port 25.

   ```bash
   nc -z -w 5 "$MX_HOST" 25 && echo reachable
   ```

   Most home networks and clouds block outgoing port 25. If it fails, test a known good host such as `gmail-smtp-in.l.google.com` before you blame the record.

4. Compare the records with the provider's setup page. Look for two providers listed at once. Mail then goes to whichever answers.

5. With permission, send one real message from an outside account to a normal address and to `postmaster@`. Ask someone to confirm that it arrived.

## Evidence to capture

- MX records per domain, with the provider.
- Whether each host resolved and answered.
- The arrival time of the test message.
- Domains that should receive mail and do not.

## Verdict

- **Pass**: Every receiving domain has correct records for its current provider, and a test message arrived.
- **Partial**: The records are correct but no test message was sent, or stale records from an old provider remain at a lower priority.
- **Fail**: A domain that should receive mail has no MX record, a host does not resolve, or the test message did not arrive.

## How to fix

1. Copy the exact MX values from your mail provider's setup page into DNS.
2. Delete every record from the previous provider.
3. Create `postmaster@` and `abuse@` as aliases to a shared mailbox.
4. For domains that never receive mail, publish a null MX.

   ```text
   parked-example.com.  MX  0 .
   ```

5. Send the test message again.

## Exceptions

- A sending-only subdomain may point its MX at the email provider to collect bounces. That is correct, so do not flag it.

## Ask the human

- "Which of these domains should receive mail: `[list]`?"
- "Who reads `postmaster@` and `abuse@`?"
