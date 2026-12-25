---
id: RATE-003
title: Rate limits are documented for the people who call the API
question: "Do your API consumers know they're about to hit a wall?"
summary: Anyone calling the API can learn its limits before hitting them, from the API docs or from response headers that show the limit and what is left.
severity: recommended
stage: growth
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, http]
effort: s
group: Documentation
related: [RATE-001, RATE-002, DOC-001, AUTH-005]
origin: expanded
---

## Why it matters

A customer builds a nightly sync against your API. It works in testing with 50 records. On launch night it sends 20,000 requests, hits a limit nobody mentioned, and half the data never arrives. Your support team now debugs their integration.

One line in the docs, or two headers on each response, would have let them build it properly the first time.

## What good looks like

- The API docs, README or OpenAPI file state the limit, the window and what it is counted by.
- Or responses carry headers with the limit and the remaining allowance.
- Endpoints with special limits are listed separately.
- The documented number matches the configured number.
- The docs show the 429 response and explain how to ask for a higher limit.

## How to verify

1. Search the docs and the API specification.

   ```bash
   git grep -nEi "rate.?limit|throttl|requests per|quota|too many requests" -- "*.md" "*.mdx" "*openapi*" "*swagger*"
   ```

2. Look at the headers on a normal response.

   ```bash
   curl -s -D - -o /dev/null "$BASE_URL$ENDPOINT" | grep -iE "ratelimit|retry-after"
   ```

   Common names are `RateLimit` with `RateLimit-Policy`, `RateLimit-Limit` with `RateLimit-Remaining`, and the older `X-RateLimit-*` set.

3. Call the endpoint twice. The remaining count should go down.

4. Compare the documented or advertised limit with the real one found in RATE-001. A wrong number is worse than none.

5. If browsers on other origins call the API, check that CORS exposes these headers. JavaScript cannot read them otherwise.

   ```bash
   git grep -nEi "exposedHeaders|Access-Control-Expose-Headers|expose_headers"
   ```

## Evidence to capture

- The page or file that documents the limits.
- The rate limit headers from a real response.
- Documented limit next to configured limit, for each group of endpoints.

## Verdict

- **Pass**: Limits are discoverable in the docs or in response headers, and they match the configuration.
- **Partial**: Some limits are discoverable, but special endpoints are missing or a documented number is out of date.
- **Fail**: The only way to learn a limit is to hit it.

## How to fix

Turn on headers first, because they cannot drift from the configuration. In `express-rate-limit` that is `standardHeaders: "draft-8"`. Most other limiters have a similar setting.

Then add a short table to the API docs.

```markdown
| Endpoints           | Limit             | Counted by |
|---------------------|-------------------|------------|
| All, signed in      | 300 per minute    | user       |
| All, anonymous      | 60 per minute     | IP address |
| POST /login         | 5 per 15 minutes  | account and IP address |
```

Add a 429 response to the OpenAPI file so generated clients know about it.

## Exceptions

- An API used only by your own frontend can document its limits in the repo. Public docs are not needed.
- Abuse limits on login and signup may be described in general terms. You do not have to hand attackers the exact threshold.

## Ask the human

- "Where would an outside developer look to find your limits?"
- "Do any customers have a custom limit? Where is that written down?"

## References

- [IETF draft: RateLimit header fields for HTTP](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/)
