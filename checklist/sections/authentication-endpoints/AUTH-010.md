---
id: AUTH-010
title: Webhooks verify signatures
question: "Could anyone POST fake events to your webhook endpoints?"
summary: Every webhook receiver checks the sender's signature against the raw body before it does anything, and it refuses unsigned, altered and replayed requests.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime]
effort: s
group: Webhooks
related: [ENV-009, AUTH-008, SECRET-001]
origin: rodric
source: voice-note-06
---

## Why it matters

A webhook endpoint is public by design. Its URL is easy to guess, and the payload format is in the provider's docs. Without a signature check, anyone can POST "payment succeeded" and your app ships the order.

Nothing in your logs will look wrong. The app did exactly what the event told it to do.

This item covers the receiver's code, in every environment. ENV-009 covers the hole a webhook needs in Zero Trust.

## What good looks like

- Every receiver verifies a signature before it parses, stores or queues the event.
- Verification uses the provider's SDK, or an HMAC with a constant-time comparison.
- It runs on the raw request body, not on re-serialized JSON.
- Old timestamps are refused when the provider signs one.
- Events are deduplicated by id, so a replay has no second effect.
- Each environment has its own signing secret, and a missing secret stops the endpoint.

## How to verify

1. List the receivers.

   ```bash
   git grep -nEi "webhook|/hooks?/|/callbacks?/|/events"
   ```

   Ask for the provider list as well. Compare it with what you found.

2. Look for verification in each one.

   ```bash
   git grep -nEi "constructEvent|construct_event|svix|x-hub-signature|stripe-signature|x-slack-signature|x-twilio-signature|createHmac|timingSafeEqual|compare_digest|hash_equals|hmac\.Equal"
   ```

3. Read each handler. Check that verification comes first, uses the raw body, and rejects when the secret is empty. Look for a bypass such as "skip in development" and find out what switches it on.

4. Send a fake event to the local app.

   ```bash
   # No signature
   curl -s -w "\nHTTP %{http_code}\n" -X POST "http://localhost:$PORT/$WEBHOOK_PATH" \
     -H "Content-Type: application/json" -d '{"id":"evt_fake","type":"payment.succeeded"}'

   # Wrong signature (use the provider's header name)
   curl -s -w "\nHTTP %{http_code}\n" -X POST "http://localhost:$PORT/$WEBHOOK_PATH" \
     -H "Content-Type: application/json" -H "$SIGNATURE_HEADER: sha256=deadbeef" \
     -d '{"id":"evt_fake","type":"payment.succeeded"}'
   ```

   Both must return a 4xx. Confirm that nothing was written to the database or queue.

5. Send a genuine test event with the provider's tool, for example `stripe listen --forward-to localhost:$PORT/$WEBHOOK_PATH` and then `stripe trigger payment_intent.succeeded`. It must be accepted. Send the same event twice and check the effect happens once.

## Evidence to capture

- A table of receivers: path, provider, verification method, file and line.
- Status codes for the unsigned, badly signed and genuine requests.
- What a repeated event did.
- Where each signing secret is read from. Never its value.

## Verdict

- **Pass**: Every receiver refuses unsigned and badly signed requests before doing any work, accepts a genuine one, and handles repeats safely.
- **Partial**: Every receiver verifies signatures, but replays are not handled, or you could read the check and not run it.
- **Fail**: Any receiver accepts an unsigned or altered event, does work before the check, or has its signing secret hardcoded.

## How to fix

Use the provider's SDK and give it the raw body.

```ts
app.post("/webhooks/stripe", async (c) => {
  const raw = await c.req.text();
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, c.req.header("stripe-signature")!, secret);
  } catch {
    return c.text("invalid signature", 400);
  }
  await enqueueOnce(event.id, event);
  return c.text("ok");
});
```

In Express, mount `express.raw({ type: "application/json" })` on the webhook route before `express.json()`. If the signing secret was ever missing or committed, rotate it.

## Exceptions

- An internal webhook behind Zero Trust with a service token is already authenticated. Record how you confirmed it is unreachable any other way.
- Some providers do not sign. Use a long random token in the URL or a header, allowlist their IPs if they publish them, and fetch the event back from their API before acting.

## Ask the human

- "`[path]` accepts unsigned events. Is something else protecting it?"
- "Which providers send you webhooks today? I want to compare that with the code."
