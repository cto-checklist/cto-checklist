---
id: AUTH-007
title: Endpoints follow auth best practices
question: "Is a new route locked by default, or only if someone remembers?"
summary: Every endpoint refuses anonymous callers unless it is on an explicit public list, and every privileged endpoint also checks the caller's role on the server.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime]
effort: m
group: Endpoints
related: [AUTH-004, AUTH-006, AUTH-008, AUTH-011, ADM-004]
origin: rodric
source: voice-note-02
---

## Why it matters

If every route has to opt in to auth, one day a route will not. It ships on a Friday, works perfectly in testing because the tester is logged in, and serves customer data to anyone with the URL.

Being logged in is not the same as being allowed. An admin route that only checks for a session is open to every customer you have. Hiding the button in the frontend changes nothing, because the attacker never opens the frontend.

## What good looks like

- Auth is applied globally. Public routes sit on a short explicit list.
- Every public route has a reason to be public.
- Privileged routes check a role or permission on the server.
- Missing credentials return 401. Insufficient rights return 403, or 404 when existence is a secret.
- WebSocket connections, server actions, GraphQL resolvers and file downloads follow the same rule.

## How to verify

1. Take the full route list from AUTH-006.

2. Find how auth is applied, and find the public list.

   ```bash
   git grep -nEi "requireAuth|isAuthenticated|authMiddleware|UseGuards|login_required|IsAuthenticated|before_action|authenticate_user|middleware\(.auth"
   git grep -nEi "publicRoutes|isPublic|@Public|AllowAny|skip_before_action|allowlist|csrf_exempt"
   ```

   Decide which pattern this is. "Locked unless listed" is default-deny. "Open unless guarded" is default-allow.

3. Call every route without credentials against the local app. Put one `METHOD /path` per line in `routes.txt` and fill parameters with a real test id.

   ```bash
   while read -r method path; do
     code=$(curl -s -o /dev/null -w "%{http_code}" -X "$method" "http://localhost:$PORT$path")
     echo "$code $method $path"
   done < routes.txt | sort
   ```

   Run this locally only, because the list includes writes and deletes. Every line that is not 401, 403 or a login redirect must be on the public list. A 400 or 500 means the handler ran before auth.

4. Repeat the privileged routes with an ordinary user's session. Each one must return 403 or 404.

5. Test the default. On a scratch branch, add a route with no auth code at all and call it anonymously. It should be refused.

6. Read three to five sensitive handlers (user data, payments, admin). Confirm the role comes from the server's own record. It must not come from the request body or an unsigned header.

## Evidence to capture

- Default-deny or default-allow, with the file and line.
- The public list, with a reason for each entry.
- The status table for anonymous calls and for an ordinary user on privileged routes.
- The result of the scratch route test.

## Verdict

- **Pass**: Auth is on by default, only intended routes answer anonymous callers, and privileged routes refuse ordinary users.
- **Partial**: Every sensitive route is protected today, but auth is added route by route, so the next one can be missed.
- **Fail**: Any sensitive route answers an anonymous caller, or any privileged route answers an ordinary user.

## How to fix

Close the open routes first. Then flip the default so it cannot happen again.

```ts
const PUBLIC = new Set(["GET /health", "POST /login", "POST /webhooks/stripe"]);

app.use("*", async (c, next) => {
  if (PUBLIC.has(`${c.req.method} ${c.req.path}`)) return next();
  const user = await getUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  c.set("user", user);
  return next();
});

app.use("/admin/*", requireRole("admin"));
```

Keep the loop from step 3 as a CI test. It reads the route list and fails when a route outside the public list answers without credentials.

## Exceptions

- A framework with no global hook can stay route by route if a lint rule or CI test fails on any unguarded route. That gives the same guarantee, so it passes.
- A service on a private network still needs auth. Record who else can reach that network.

## Ask the human

- "These routes answer without credentials: `[list]`. Which are public on purpose?"
- "Auth is added per route here. What stops someone from forgetting it?"

## References

- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
