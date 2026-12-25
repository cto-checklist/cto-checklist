---
id: CACHE-003
title: Private responses can never land in a shared cache
question: "Could one customer be served another customer's account page?"
summary: Every response that depends on who is logged in is marked private or no-store, and a request without a session never receives a cached copy of it.
severity: critical
stage: foundation
scope: project
applies_when: [http-api, user-accounts]
automation: assisted
evidence: [http, repo, runtime]
effort: m
group: Private data
related: [SEC-003, CACHE-001, AUTH-007]
origin: added
---

## Why it matters

A shared cache does not know who is asking. If your account page can be cached, the first customer to load it fills the cache and the next one sees their name, address and orders. There is no attacker and no error in the logs. You find out from a frightened customer.

It usually starts as a speed fix. Someone caches a slow page, or a framework begins to cache pages by default, and nobody notices that the page includes the user's name. This item covers what the app sends. SEC-003 covers edge rules that override it.

## What good looks like

- Logged-in pages and API responses send `Cache-Control: private` or `no-store`.
- That is the default for the app. Public caching is an explicit choice per route.
- Cached public pages contain no user data and no `Set-Cookie`.
- In-app caches (Redis, framework data cache) include the user or tenant id in the key.
- A test proves that an anonymous request never gets a private page.

## How to verify

1. List routes that opt in to public caching, and read each handler for user data.

   ```bash
   grep -rnE "s-maxage|public, *max-age|revalidate|unstable_cache|use cache|cache_page|caches_action|fresh_when" \
     --include="*.ts" --include="*.tsx" --include="*.js" --include="*.py" --include="*.rb" --include="*.go" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.next .
   ```

2. Request private pages with a test account and read the headers. Keep the cookie in a variable, out of the notes.

   ```bash
   for p in $PRIVATE_PATHS; do
     echo "== $p"
     curl -s -o /dev/null -D - -H "Cookie: $TEST_SESSION_COOKIE" "$BASE_URL$p" \
       | grep -iE "^(cache-control|cf-cache-status|x-vercel-cache|age|vary):"
   done
   ```

   The loop is written for `bash`.

3. Straight after each one, request the same URL with no cookie.

   ```bash
   curl -s -i "$BASE_URL$PRIVATE_PATH" | head -20
   ```

   You want a 401 or a redirect to login. If the test user's data is in the body, stop and report it at once.

4. Repeat with a second test account, and with a static-looking suffix such as `/account/x.css`. Some caches decide by file extension, and some apps ignore the extra path.

5. Read the keys of the in-app cache.

   ```bash
   grep -rnE "(redis|cache|kv)\.(get|set|remember|wrap|fetch)\(" --include="*.ts" --include="*.js" \
     --include="*.py" --include="*.rb" --include="*.php" --exclude-dir=node_modules --exclude-dir=vendor . | head -40
   ```

   A key like `"dashboard"` that holds one user's data is the same bug inside the app.

## Evidence to capture

- Headers for each private path sampled.
- The result of the request without a cookie.
- Routes with public caching, and whether they contain user data.
- Any in-app cache key that lacks a user or tenant id.

## Verdict

- **Pass**: Private responses are marked private or no-store by default, no anonymous or second-user request got another user's data, and in-app keys are scoped.
- **Partial**: No leak was found, but private responses have no cache header and depend on the CDN's defaults.
- **Fail**: A private response is publicly cacheable, or any request returned another user's data.

## How to fix

Set the safe default in one place and opt out per route.

```ts
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next(); // a public route sets its own header after this
});
```

If a page is mostly public, cache the page and load the user's part with a separate private request. Put the user or tenant id in every in-app cache key that needs it. Add a test that logs in, loads a private page, then requests it with no session.

If you found a leak, purge the CDN cache now, then follow your incident process. It may be a reportable data breach.

## Exceptions

- Caching a private response in the user's own browser with `private, max-age=60` is fine.
- Edge caching keyed by session or user is acceptable when the key is built on purpose and tested.

## Ask the human

- "Has anyone ever reported seeing someone else's name or data?"
- "Can I have two test accounts in different organisations?"
