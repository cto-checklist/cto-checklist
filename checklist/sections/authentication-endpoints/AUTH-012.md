---
id: AUTH-012
title: Password reset and sign-in links are single-use and expire
question: "Does last month's password reset email still open the account?"
summary: Reset, invite and magic sign-in links work once, expire quickly, reveal nothing about who has an account, and a password reset ends every existing session.
severity: critical
stage: foundation
scope: project
applies_when: [user-accounts]
automation: auto
evidence: [repo, runtime]
effort: s
group: Auth system
related: [AUTH-001, AUTH-004, RATE-001]
origin: added
---

## Why it matters

A reset link is a password. It sits in an inbox, gets forwarded, and lands in browser history. If it never expires, anyone who finds an old email owns the account, however strong the real password is.

Reset is also what users do when they think they were hacked. If the attacker's session survives the reset, the user believes they are safe and is not.

## What good looks like

- Links expire: about an hour or less for resets and sign-in, a few days for invites.
- A link works once. A newer link cancels the older ones.
- Tokens come from a secure random generator with at least 128 bits, and only a hash is stored.
- The host in the link comes from config, not from the request's `Host` header.
- The reset form gives the same answer whether or not the email has an account.
- A reset ends all other sessions and emails the account owner.

## How to verify

1. Find the code that creates and redeems these links.

   ```bash
   git grep -nEi "reset.?password|password.?reset|forgot.?password|magic.?link|invit(e|ation).*token|verification.?token"
   ```

   Check how the token is generated. `Math.random()`, a timestamp or a hash of the email is a fail.

2. On the local app, with a local mail catcher, request a reset for a test user. Open the link and set a new password. Open the same link again. It must be refused.

3. Request two resets in a row. Use the first link. It should no longer work.

4. Test expiry. Request a link, move its expiry into the past in the local database, and use it. It must be refused.

5. Sign in as the test user in one browser. Reset the password in another. Reload the first. It must be signed out.

6. Compare the response for a known and an unknown address, both body and time.

   ```bash
   for e in "$KNOWN_EMAIL" "nobody-here@example.com"; do
     curl -s -w "\nHTTP %{http_code} in %{time_total}s\n" -X POST "http://localhost:$PORT/$FORGOT_PATH" \
       -H "Content-Type: application/json" -d "{\"email\":\"$e\"}"
   done
   ```

7. Send the reset request with `-H "Host: evil.example"` and read the captured email. The link must still point at your own domain.

## Evidence to capture

- The token generator, storage format and lifetime, with file and line.
- The result of each test: reuse, older link, expired, other session, unknown email, forged host.
- A redacted copy of the link's host and path. Never a live token.

## Verdict

- **Pass**: Used, older and expired links are refused, a reset ends other sessions, the form reveals nothing, and the link host is fixed.
- **Partial**: Links are random, single-use and expire, but a lesser piece is missing, such as identical responses or the notification email.
- **Fail**: A link works twice or never expires, the token is guessable, the host can be forged, or old sessions survive a reset.

## How to fix

Use the reset flow in your auth library if it has one. If you must own the code, keep one table and one redeem query.

```sql
-- Redeem in one step, so two clicks cannot both succeed
UPDATE login_tokens SET used_at = now()
WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
RETURNING user_id;
```

If a row comes back, change the password, delete the user's sessions, and send the "your password was changed" email in the same flow.

Mail scanners open links before people do. Make the link open a page with a button, and redeem the token on the button's POST.

## Exceptions

- With a hosted login provider, check its settings for lifetime and session revocation, then test steps 2 and 5 through the real flow.
- An app that signs users in only through company SSO has no reset flow. Check the invites and mark the rest not applicable.

## Ask the human

- "Invite links have no expiry. Is anyone relying on old ones?"

## References

- [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
