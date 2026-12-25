---
id: AUTH-001
title: Auth system is simple, not convoluted
question: "Can you explain your auth flow in two sentences?"
summary: One clear path takes a request from credentials to a known user, and someone reading the code for the first time can explain it in two or three sentences.
severity: recommended
stage: foundation
scope: project
applies_when: [user-accounts]
automation: auto
evidence: [repo, runtime]
effort: l
group: Auth system
related: [AUTH-002, AUTH-003, AUTH-007]
origin: rodric
source: voice-note-02
---

## Why it matters

Auth bugs live in the gaps between mechanisms. An app starts with sessions, adds JWTs for mobile, then adds a second middleware for partners. Each one works alone. Then someone fixes logout in one of them, and a stolen token still works through the other two.

A convoluted system also cannot be reviewed. If nobody can say how a request becomes a user, nobody can say whether a change broke it.

## What good looks like

- The flow fits in two or three sentences: how a user logs in, what they carry afterwards, and where it is checked.
- One module turns a request into a user. Every route goes through it.
- Each extra mechanism (API keys, service tokens) has a stated purpose and its own clear boundary.
- Password hashing, token signing and session handling come from a maintained library or provider.
- Login, logout, refresh and revocation are each in one obvious place.

## How to verify

1. Find the mechanisms in use.

   ```bash
   git grep -nEi "passport|jsonwebtoken|jose|express-session|next-auth|better-auth|lucia|clerk|auth0|supabase|firebase-admin|devise|omniauth|django.contrib.auth|flask_login|sanctum|golang-jwt" \
     -- package.json '*/package.json' 'requirements*.txt' pyproject.toml Gemfile composer.json go.mod
   ```

2. Find every place that reads a credential from a request.

   ```bash
   git grep -nEi "authorization['\"\`]|bearer |cookies?\(\)|req\.cookies|x-api-key|getSession|getServerSession|currentUser|current_user" \
     -- '*.ts' '*.tsx' '*.js' '*.py' '*.go' '*.rb' '*.php'
   ```

   Group the hits by module. One module is ideal. Several modules that each parse a token are a warning.

3. Read those files. Trace one request from arrival to handler: credential read, credential checked, user loaded, permission checked.

4. Prove the trace. Run the app, log in as a test user, and call one protected route. Confirm the cookie or token you receive is the one you predicted. Log out, replay it, and record what happens.

5. Write the flow in two or three sentences. If you need more, write down what forced you to.

## Evidence to capture

- Your two or three sentence explanation, with the file and line for each step.
- The list of mechanisms and what each one is for.
- Every module that reads credentials directly.
- The result of replaying a credential after logout.

## Verdict

- **Pass**: You can explain the flow in two or three sentences, one module resolves the user, and the running app behaves as you described.
- **Partial**: The main flow is clear, but a leftover or second mechanism has no stated purpose, or you could not run the app to confirm the trace.
- **Fail**: You cannot explain the flow after reading the code, competing mechanisms protect the same routes, or token checks are copied into individual handlers.

## How to fix

Pick the mechanism that should win. Write one function that returns the user or nothing, and make everything call it.

```ts
// auth.ts: the only file that reads the session cookie
export async function getUser(req: Request): Promise<User | null> {
  const token = readSessionCookie(req);
  return token ? sessions.findActiveUser(token) : null;
}
```

Move routes over one group at a time, then delete the old mechanism. If you wrote your own password or token code, replace it with a maintained library. Write the characterization tests from AUTH-004 before you start.

## Exceptions

- Browser sessions for people and API keys for machines are two mechanisms with two jobs. That is fine when the boundary is clear.
- A migration between auth systems may run both for a while. Ask for the end date.

## Ask the human

- "I found `[A]` and `[B]` both authenticating users. Which one is current, and what still needs the other?"
- "I could not trace how `[route]` learns who the user is. Can you walk me through it?"
