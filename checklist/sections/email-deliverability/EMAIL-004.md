---
id: EMAIL-004
title: DMARC is enforced and someone reads the reports
question: "What's your DMARC policy? p=none is basically nothing."
summary: Every domain you own has a DMARC policy of quarantine or reject, reports go to a tool or mailbox, and a named person reviews them.
severity: critical
stage: foundation
scope: org
applies_when: []
automation: assisted
evidence: [dns, saas, human]
effort: m
group: Authentication
related: [EMAIL-002, EMAIL-003, DNS-001, DNS-006]
origin: rodric
source: voice-note-12
---

## Why it matters

SPF and DKIM only produce results. DMARC tells the receiver what to do with a message that fails. At `p=none` the answer is "deliver it anyway", so anyone can still send a fake invoice from your exact address to your customers.

DMARC also sends you reports. They are the only way to see every server in the world that sends as you, including the tool that marketing connected last month. Large mailbox providers now require a DMARC record from bulk senders, so a missing one hurts normal delivery too.

## What good looks like

- The root domain has a DMARC record with `p=quarantine` or `p=reject`.
- The subdomain policy (`sp=`) is not weaker than the main one.
- `rua=` sends reports to a tool or mailbox that someone checks at least monthly.
- Real mail passes with alignment, so enforcement does not hurt you.
- Domains that never send mail are set to `p=reject`.

## How to verify

1. Read the record for every domain in the inventory, including parked ones.

   ```bash
   for d in $DOMAINS; do echo "$d: $(dig +short TXT "_dmarc.$d")"; done
   ```

   Subdomains inherit from the root unless they have their own record. Check known sending subdomains too.

2. Read the tags. `p=` is the policy, `sp=` the subdomain policy, `rua=` the report address. A `pct=` below 100 means that only part of the mail is covered.

3. If reports go to a different domain, that domain must allow it.

   ```bash
   dig +short TXT "$DOMAIN._report._dmarc.$REPORT_DOMAIN"
   ```

   It should return `v=DMARC1`. Without it, reports are dropped.

4. Open the report tool. Look at the last 30 days: the volume, the share that passes, and every source that fails. Ask who looked at it last, and when.

5. Send a message from each of your services and confirm `dmarc=pass` in `Authentication-Results`.

## Evidence to capture

- The DMARC record per domain.
- The report destination and the date of the last review.
- Pass rate for the last 30 days, and the failing sources.
- If the policy is `none`: how long it has been, and the plan.

## Verdict

- **Pass**: All sending domains are at quarantine or reject, non-sending domains are at reject, reports arrive, and a named person reviewed them in the last month.
- **Partial**: The policy is `p=none` with reports arriving and a dated plan under three months. Also partial when enforcement is on but nobody reads the reports, or a parked domain has no record.
- **Fail**: A sending domain has no DMARC record, has no report address, or has been at `p=none` with no plan.

## How to fix

1. Publish a monitoring record today. It changes nothing about delivery.

   ```text
   _dmarc.example.com.  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@example.com"
   ```

2. Send reports to a tool that reads the XML for you. Cloudflare DMARC Management and Postmark's DMARC tool are easy starts.
3. For two to four weeks, fix every legitimate source that fails. The fix is almost always DKIM on your own domain (EMAIL-003).
4. Move to `p=quarantine`, wait two weeks, then `p=reject`.
5. Lock domains that never send with `v=DMARC1; p=reject;`, plus the SPF record `v=spf1 -all`.

## Exceptions

- Mailing lists and some forwarders break alignment. If your staff depend on them, stopping at `p=quarantine` is a fair choice. Write it down.

## Ask the human

- "How long has the policy been at `p=none`, and what is blocking the next step?"
- "Who read the last DMARC report, and what did they change because of it?"

## References

- https://dmarc.org/overview/
