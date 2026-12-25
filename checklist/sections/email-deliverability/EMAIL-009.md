---
id: EMAIL-009
title: Unsubscribing takes one click and complaint rates are watched
question: "Is it easier to unsubscribe from your emails or to report them as spam?"
summary: Marketing email carries one-click unsubscribe headers that work, opt-outs apply everywhere within two days, and the spam complaint rate stays under 0.1 percent.
severity: critical
stage: growth
scope: [org, project]
applies_when: [email-sending]
automation: assisted
evidence: [runtime, saas, repo]
effort: m
group: Deliverability
related: [EMAIL-005, EMAIL-007, GDPR-008]
origin: added
---

## Why it matters

When leaving is hard, people press "Report spam". Mailbox providers count those presses. Google tells senders to stay under 0.1 percent and never reach 0.3 percent. Above that, your mail goes to spam or is refused, and that can include receipts and password resets.

Google and Yahoo also require bulk senders to support one-click unsubscribe in the message headers. A link in the footer that opens a login page does not count. Some countries' laws forbid it too. Ask your lawyer about the markets you send to.

## What good looks like

- Marketing messages have `List-Unsubscribe` with an https address, and `List-Unsubscribe-Post`.
- The footer link works without logging in.
- An opt-out takes effect within two days, across every tool that sends marketing.
- Transactional mail keeps working after someone opts out of marketing.
- The complaint rate is watched, with an alert at 0.1 percent.

## How to verify

1. Get a real marketing message, open the original and find the headers.

   ```bash
   grep -iE -A1 "^list-unsubscribe" message.eml
   ```

   You should see both:

   ```text
   List-Unsubscribe: <https://news.example.com/u/abc123>
   List-Unsubscribe-Post: List-Unsubscribe=One-Click
   ```

2. Using your own test subscription, do what the mailbox provider does. This changes that subscription.

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" -X POST -d "List-Unsubscribe=One-Click" "$UNSUBSCRIBE_URL"
   ```

   It must succeed without cookies, a login or a confirmation page.

3. Check that the test address is now suppressed in the platform. Then check your own database and any second tool.

4. Trigger a password reset for the same address. It must still arrive.

5. Read the complaint rate for the last 30 days in the platform and in Google Postmaster Tools.

6. Look for code that sends product news or offers through the transactional path. That mail needs an unsubscribe option too.

## Evidence to capture

- The two headers from a real message.
- The status code of the one-click request.
- Where the opt-out was recorded, and how long it took to spread.
- The 30-day complaint rate.

## Verdict

- **Pass**: One-click unsubscribe works, the opt-out reaches every marketing tool within two days, and complaints are under 0.1 percent.
- **Partial**: The footer link works but the headers are missing, or complaints are between 0.1 and 0.3 percent with work under way.
- **Fail**: Unsubscribing needs a login or an email to support, opt-outs are ignored by any tool, or complaints are at 0.3 percent or more.

## How to fix

1. Turn on list unsubscribe in your marketing platform. Most add both headers for you once the setting is on.
2. If you send bulk mail from your own code, add the headers and a POST endpoint that takes a signed token.
3. Keep one suppression list. Sync it to every tool through webhooks.
4. Set up Google Postmaster Tools and check it after each large send.
5. If complaints are high, stop mailing inactive people first. It is the fastest fix.

## Exceptions

- Purely transactional messages do not need an unsubscribe link. A receipt with a promotion in it is no longer purely transactional.

## Ask the human

- "If someone unsubscribes in the marketing tool, does the sales tool still email them?"
- "Who would notice if spam complaints doubled this week?"

## References

- https://support.google.com/a/answer/81126
- https://www.rfc-editor.org/rfc/rfc8058
