---
id: AUTH-009
title: Auth check is cheap
question: "How much does it cost you to say no to a bad token?"
summary: Checking a credential takes at most a signature check or one indexed or cached lookup, with no password hashing and no outside call on every request.
severity: recommended
stage: growth
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime]
effort: m
group: Endpoints
related: [AUTH-008, ADM-005, PERF-001]
origin: rodric
source: voice-note-02
---

## Why it matters

The auth check runs on every request, including the ones you refuse. If it takes 100 ms of CPU, a few dozen junk requests per second fill a server. The attacker does not need a valid login. They only need to make you check.

It is a tax on real users too. A slow auth check makes every page slow, and nobody finds it, because each endpoint looks fine on its own.

## What good looks like

- Validating a credential is a signature check, a cache read, or one indexed query.
- Password hashing (bcrypt, argon2, scrypt) runs only at login, signup and password change.
- API keys are long random strings stored as a fast hash such as SHA-256, and found by index.
- An outside identity provider is not called on every request. Its public keys are cached.
- The user and permissions are loaded at most once per request.
- Revocation still works. Cheap does not mean a token that nobody can cancel.

## How to verify

1. Read the function that resolves the user. List every query, network call and hash it performs.

2. Find slow hashing outside login.

   ```bash
   git grep -nE "bcrypt|argon2|scrypt|pbkdf2|check_password|password_verify|CompareHashAndPassword"
   ```

   Every hit should belong to login, signup or a password change. API key checks are the usual surprise.

3. Find identity provider calls on the request path.

   ```bash
   git grep -nEi "introspect|userinfo|getUser\(|verifyIdToken|createRemoteJWKSet|jwks"
   ```

4. Count the queries. Turn on query logging in the local database or ORM, then make one request with a valid credential and one with an invalid one. Count the auth queries in each.

5. Confirm the session or API key lookup uses an index. In Postgres:

   ```sql
   EXPLAIN SELECT * FROM sessions WHERE token_hash = 'x';
   ```

   A small local table may show a sequential scan anyway. If so, check that the index exists.

6. Measure the refusal. Send bad credentials to the local app and read the latency.

   ```bash
   npx autocannon -c 20 -d 10 -H "authorization=Bearer invalid" "http://localhost:$PORT/$PROTECTED_PATH"
   ```

   Compare it with the basic health endpoint under the same load. The two should be close.

## Evidence to capture

- The auth steps on each request, with file and line.
- Queries per request for a valid and an invalid credential.
- Latency of a refused request next to the health endpoint.
- How a session or key is revoked, and how long that takes to work.

## Verdict

- **Pass**: The check is a signature, cache read or single indexed lookup, a refused request costs about as much as a health check, and revocation works.
- **Partial**: The cost is acceptable today, but the check repeats queries within a request, or lacks an index, or could not be measured.
- **Fail**: Slow password hashing or an uncached outside call runs on every request, or the lookup scans a table.

## How to fix

- **Hashing on every request**: exchange the password for a session at login. For API keys, generate 32 random bytes and store the SHA-256.
- **Provider call on every request**: verify the provider's signed token locally with its cached public keys.
- **Slow lookup**: add a unique index on the token hash.
- **Still too much load**: cache the session in Redis with a short lifetime, and delete the entry on logout or disable.

Do not jump to long-lived JWTs to save one query. An indexed lookup is cheap, and it lets you cut off an account immediately, which ADM-005 needs.

## Exceptions

- One indexed query per request is fine for most apps. Move to a cache when measurements say so.
- Sensitive actions may do more work, such as asking for the password again.

## Ask the human

- "Every request calls `[provider]` to check the token. Is that for instant revocation, or just how it was set up?"
