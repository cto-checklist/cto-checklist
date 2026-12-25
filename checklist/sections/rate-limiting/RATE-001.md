---
id: RATE-001
title: Rate limiting is on and counted per client
question: "Could one angry script hit your API until it falls over?"
summary: Requests are limited at the edge, the gateway or in the app, and each client has its own counter, so one abusive caller cannot use up the capacity of everyone else.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: assisted
evidence: [repo, runtime, http, saas]
effort: s
group: Limits
related: [RATE-002, RATE-004, SEC-001, SEC-002, LST-005]
origin: expanded
---

## Why it matters

Someone writes a loop with no delay and points it at your search endpoint. Every request runs a database query. The connection pool fills, checkout starts timing out, and the app is down because of one laptop.

A single global counter does not solve this. The script burns the whole allowance and every real customer gets rejected with it. The limit has to belong to the client.

## What good looks like

- A limit exists in at least one layer: Cloudflare, nginx, an API gateway or app middleware.
- It covers every public route, including unauthenticated ones.
- The counter is keyed on user ID, API key or client IP.
- The client IP comes from a header only your own proxy can set. A caller cannot change it.
- When the app runs on several instances, the counters live in a shared store such as Redis or at the edge.
- Signed-in users and anonymous callers have different limits. This is recommended, not required.

## How to verify

1. Look for limits in infrastructure config and in the app.

   ```bash
   git grep -nEi "limit_req|limit_conn|ratelimit|rate_limit|throttl" -- "*.conf" "*.tf" "*.toml" "*.yml" "*.yaml"
   git grep -nEi "express-rate-limit|rate-limiter-flexible|@fastify/rate-limit|@upstash/ratelimit|django-ratelimit|flask-limiter|slowapi|x/time/rate|redis_rate|ulule/limiter|rack-attack|RateLimiter" \
     -- ":(exclude)*lock*"
   ```

   Ignore libraries such as `p-limit` and `bottleneck`. They slow down your own outgoing calls and protect nothing here.

2. If the zone is on Cloudflare, read the active rate limiting rules. The token needs read access to the zone's WAF settings. A 404 means no rules exist.

   ```bash
   curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
     "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/rulesets/phases/http_ratelimit/entrypoint"
   ```

3. Read the limiter setup. Write down the key, the window, the limit, the store and which routes skip it.

4. Send a burst locally or to staging. Use more requests than the limit allows.

   ```bash
   seq 1 300 | xargs -P 20 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
     "$BASE_URL$ENDPOINT" | sort | uniq -c
   ```

   You should see 429s. All 200s means no limit was reached.

5. While that client is blocked, call the same endpoint as a second client: another user token, or another network. It should still work.

6. Try to dodge the limit by faking the client IP. A 200 while you are blocked means the limiter trusts a header anyone can send. Test through the real proxy, because the proxy may overwrite the header.

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" -H "X-Forwarded-For: 203.0.113.9" "$BASE_URL$ENDPOINT"
   ```

## Evidence to capture

- The layer and the file or rule that sets each limit.
- Limit, window, key and counter store.
- Status code counts from the burst.
- Results from the second client and from the faked header.
- Public routes with no limit.

## Verdict

- **Pass**: A burst from one client produces 429s, a second client is unaffected, and a faked header does not reset the counter.
- **Partial**: Per-client limits are configured, but some public routes are uncovered, counters are separate on each instance, or you could not run the burst.
- **Fail**: There is no limit, there is one global counter for everyone, or a caller can get a fresh allowance by changing a header.

## How to fix

Start at the edge. A Cloudflare rate limiting rule on `/api/*`, counted per IP, takes minutes and stops traffic before it costs you anything. An equivalent rule in another CDN or gateway is fine.

Then add an app limit keyed on the user, because an office full of customers can share one IP.

```ts
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";

app.set("trust proxy", 1); // the exact number of proxies in front of the app

app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: (req) => (req.user ? 300 : 60),
  keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: new RedisStore({ sendCommand: (...args) => redis.sendCommand(args) }),
}));
```

Set the first limit at several times what your busiest real client does today. Lower it once you have watched the logs.

## Exceptions

- A service reachable only on a private network can rely on its callers. Record how you confirmed it is not public.
- Webhook endpoints may have a much higher limit for the provider, as long as signatures are checked first (AUTH-010).
- Health endpoints polled by your own infrastructure can be excluded.

## Ask the human

- "Where is rate limiting configured: Cloudflare, nginx, a gateway or the app?"
- "I may not have access to the edge rules. Can you export them or give me a read-only token?"
- "Which client sends the most legitimate traffic, and how much?"

## References

- [Cloudflare rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)
- [OWASP API4: Unrestricted Resource Consumption](https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/)
