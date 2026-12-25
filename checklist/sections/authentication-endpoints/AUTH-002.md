---
id: AUTH-002
title: Auth system is documented
question: "Does the auth documentation match what the code actually does?"
summary: A short document in the repo describes how users log in, what they carry, how it expires and how routes are protected, and it matches the running code.
severity: recommended
stage: foundation
scope: project
applies_when: [user-accounts]
automation: auto
evidence: [repo, runtime]
effort: s
group: Auth system
related: [AUTH-001, AUTH-003, DOC-002, DOC-003]
origin: rodric
source: voice-note-02
---

## Why it matters

A new engineer adds an endpoint and has to guess how to protect it. They copy the nearest example. If the nearest example is wrong, you now have two unprotected endpoints.

Wrong documentation is worse than none. If the document says tokens expire in an hour and the code says thirty days, your incident plan is built on a number that is not true.

## What good looks like

- One document in the repo covers auth. The README or agent file links to it.
- It covers login, logout, session or token lifetime, refresh, revocation and password reset.
- It names the roles and says what each can do.
- It shows how to protect a new route, and how to mark one public.
- It names any outside provider and which settings live in that provider's dashboard.
- Every claim matches the code.

## How to verify

1. Find the documentation.

   ```bash
   git ls-files '*.md' '*.mdx' | xargs grep -liE "authenticat|authoriz|session|log ?in" 2>/dev/null
   ```

2. Read it next to the flow you traced in AUTH-001. List each factual claim: mechanism, cookie or header name, lifetime, roles, public routes.

3. Check each claim against the code. Start with lifetimes, because they drift most often.

   ```bash
   git grep -nEi "expiresIn|maxAge|max_age|SESSION_COOKIE_AGE|SESSION_LIFETIME|timeout_in|access_token_expire|setExpirationTime" \
     -- '*.ts' '*.js' '*.py' '*.rb' '*.php' '*.go' '*.yml' '*.yaml'
   ```

4. Confirm one claim against the running app. Log in locally and read the cookie's `Max-Age` or `Expires`. For a JWT, compare `exp` with `iat`.

   ```bash
   curl -s -D - -o /dev/null -X POST "http://localhost:$PORT/$LOGIN_PATH" \
     -H "Content-Type: application/json" -d "$TEST_LOGIN_JSON" \
     | grep -i "^set-cookie" | sed -E 's/=[^;]+;/=[redacted];/'
   ```

5. Follow the "protect a new route" instructions on a scratch branch. Call the new route without credentials. It should refuse you.

## Evidence to capture

- The path of the document.
- A table of claims, each marked true, false or not found, with a file and line.
- The documented lifetime next to the observed one.
- Topics that are missing.

## Verdict

- **Pass**: The document exists in the repo, covers the points above, and every claim you checked is true.
- **Partial**: The document is accurate but skips a named topic such as revocation or roles, or it lives outside the repo with no link.
- **Fail**: There is no auth documentation, or it contradicts the code on how auth works.

## How to fix

Write one page from the AUTH-001 trace. An agent can draft it from the code. A person who knows the system should correct it.

```markdown
# Auth
- Mechanism: server-side session, cookie `sid`, 14 days, renewed on use
- Login: `src/auth/login.ts`. Logout deletes the session row.
- Roles: member, admin. Checked in `requireRole()`.
- Protect a route: nothing to do, all routes need a session.
- Make a route public: add it to `PUBLIC_ROUTES` with a comment saying why.
```

Link it from the README and from the agent context file. Ask for the document to change in the same pull request whenever the auth code changes.

## Exceptions

- An app that uses a hosted provider with default settings can link to the provider's docs. It still needs a few lines on how the app checks the session and which defaults were changed.

## Ask the human

- "I found no auth documentation in the repo. Does it live in a wiki or another tool?"
- "The document says `[X]` and the code does `[Y]`. Which one is intended?"
