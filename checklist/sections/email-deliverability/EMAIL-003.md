---
id: EMAIL-003
title: Every email you send is signed with DKIM
question: "Are your emails actually cryptographically signed?"
summary: Each service that sends as your domain signs with a DKIM key published under your own domain, and a real received message shows dkim=pass.
severity: critical
stage: foundation
scope: org
applies_when: [email-sending]
automation: assisted
evidence: [dns, runtime, saas]
effort: s
group: Authentication
related: [EMAIL-002, EMAIL-004, EMAIL-006]
origin: rodric
source: voice-note-12
---

## Why it matters

DKIM puts a signature on each message, which proves that it came from your domain and was not changed on the way. It does not encrypt anything. Large mailbox providers use it to decide whose reputation a message belongs to. With no signature you have no reputation, and new mail starts from suspicion.

It is also the check that survives forwarding. SPF breaks when a customer forwards your mail to another account. DKIM usually does not.

## What good looks like

- Every sending service has its own selector and key in your DNS.
- The signing domain (`d=` in the header) is yours, not the provider's.
- RSA keys are 2048 bits, or 1024 only where a provider cannot do better.
- Old selectors from services you left are removed.

## How to verify

1. List all selectors through the DNS API. This is the only complete way, because selectors cannot be discovered from outside.

   ```bash
   curl -s -H "Authorization: Bearer $CF_API_TOKEN" \
     "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records?per_page=100" \
     | jq -r '.result[] | select(.name|contains("_domainkey")) | [.type,.name,(.content|.[0:60])] | @tsv'
   ```

   Include CNAMEs. Many providers use them so that they can rotate keys for you.

2. Without access, try common selectors.

   ```bash
   for s in google selector1 selector2 s1 s2 k1 k2 k3 pm resend mandrill default; do
     r=$(dig +short TXT "$s._domainkey.$DOMAIN" | head -c 80); [ -n "$r" ] && echo "$s: $r"
   done
   ```

   Finding nothing this way proves nothing. Amazon SES, for example, uses random names.

3. Check the key. The record needs a `p=` value that is not empty. An empty `p=` means the key was revoked.

4. Prove it with a real message. Send one from every service to a mailbox you control, open the original and read the headers.

   ```text
   Authentication-Results: ... dkim=pass header.d=example.com
   ```

   The domain after `header.d=` must be yours. A pass for the provider's domain does not help your DMARC.

## Evidence to capture

- Selectors found and the service each belongs to.
- The `dkim=` result and signing domain for each service.
- Services that send without your signature.
- Selectors with no known owner.

## Verdict

- **Pass**: Every sending service signs with your domain, confirmed by headers from real messages.
- **Partial**: Valid keys are published for every service but you could not inspect a real message, or a minor service signs with its own domain.
- **Fail**: A service that sends to customers has no DKIM, signs only with the provider's domain, or its key is missing or revoked.

## How to fix

1. In each provider's dashboard, open the domain authentication page and add the DNS records it gives you.
2. In Cloudflare, set DKIM CNAMEs to "DNS only". A proxied one will not verify.
3. Click verify, send a test message and read the headers.
4. Google Workspace does not sign with your domain until you generate the key and press start. Many companies miss that second step.
5. Delete selectors for services you left. A forgotten key can still sign as you.

## Exceptions

- A service that only sends internal notices from its own domain does not need your signature.

## Ask the human

- "I found these selectors and cannot match them to a service: `[list]`. Who set them up?"
- "Can you send me a test message from each of these tools: `[list]`?"
