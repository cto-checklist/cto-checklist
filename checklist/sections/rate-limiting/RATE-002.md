---
id: RATE-002
title: Hitting a limit returns a clear 429 that clients handle
question: "What does your client actually do when it gets rate-limited?"
summary: A rate-limited request gets HTTP 429 with a readable message and a retry time. Your own clients wait and try again instead of crashing or hammering the server.
severity: recommended
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime, http]
effort: s
group: Limits
related: [RATE-001, RATE-003, MON-003, RES-001]
origin: expanded
---

## Why it matters

A limiter that answers with a 500 or an HTML error page looks like an outage. The customer opens a ticket, your error alerts fire, and an engineer spends an hour chasing a system that worked as designed.

The client side matters just as much. A client that retries at once after a 429 turns a small burst into a constant flood. One that ignores the response shows the user a blank screen.

## What good looks like

- The status code is 429, not 500, 503 or 403.
- The body uses the same error format as the rest of the API and says the limit was reached.
- A `Retry-After` header tells the client how long to wait. This is a strong preference, not a requirement.
- The response does not reveal internals such as Redis keys or stack traces.
- Your own frontend, mobile app and SDK wait before retrying, and stop after a few attempts.
- 429s appear in the logs with the client that caused them.

## How to verify

1. Find where the response is built.

   ```bash
   git grep -nEi "429|too many requests|TooManyRequests|retry-after|limit_req_status"
   ```

   nginx answers 503 by default when `limit_req` rejects a request. Check that `limit_req_status 429;` is set.

2. Trigger the limit locally or on staging, then read the full response.

   ```bash
   seq 1 300 | xargs -P 20 -I{} curl -s -o /dev/null "$BASE_URL$ENDPOINT"
   curl -s -i "$BASE_URL$ENDPOINT"
   ```

   Check the status line, the `Retry-After` header, the content type and the body.

3. Wait for the advertised time and call again. It should succeed.

4. Find how your own clients treat a 429. Look at the shared HTTP client, its retry settings and its error screen.

   ```bash
   git grep -nEi "retry|backoff|status === 429|status_code == 429"
   ```

5. Run the frontend against a mocked 429 and watch the network tab. Count the retries and look at what the user sees.

6. Break the limiter's store. Stop Redis locally and call the endpoint. The app should follow a deliberate choice, either allowing or refusing the request, and should not hang.

## Evidence to capture

- The raw 429 response, with headers and body.
- Whether the request worked after the wait.
- The file and line of the client retry logic, and the number of retries seen.
- What happens when the limiter store is down.

## Verdict

- **Pass**: The limit returns 429 with a clear body in the API's usual format, and your own clients back off.
- **Partial**: The status is 429, but the body is empty or in a different format, or your own clients do not back off.
- **Fail**: The limit returns 500, 503 or a misleading error, the app crashes, the response leaks internals, or clients retry in a tight loop.

## How to fix

Set the status and body in the limiter.

```ts
rateLimit({
  // ...limits from RATE-001
  handler: (req, res) =>
    res.status(429).json({
      error: { code: "rate_limited", message: "Too many requests. Please try again shortly." },
    }),
});
```

In nginx, add `limit_req_status 429;`. On Cloudflare, choose a custom JSON response for API routes if your plan offers it.

In the client, read `Retry-After`, wait that long plus a small random delay, and give up after about three attempts. Only retry requests that are safe to repeat. Put this in the shared HTTP client so every call gets it.

## Exceptions

- Some teams silently drop or challenge obvious attack traffic at the edge. That is fine for bots. Real API clients still need a 429.

## Ask the human

- "Has a real customer ever hit the limit? What did they see?"
- "If the rate limit store is down, should requests be allowed or refused?"

## References

- [RFC 6585, section 4: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585#section-4)
- [RFC 9110: Retry-After](https://www.rfc-editor.org/rfc/rfc9110#field.retry-after)
