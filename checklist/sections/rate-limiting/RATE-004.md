---
id: RATE-004
title: Login, reset and costly endpoints have their own tight limits
question: "How many passwords can someone try on one account tonight?"
summary: Endpoints that guard an account, send a message or cost real money per call have limits far below the general one, counted by account as well as by IP address.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: assisted
evidence: [repo, runtime, saas]
effort: s
group: Limits
related: [RATE-001, AUTH-007, AUTH-008, COST-002]
origin: added
---

## Why it matters

A general limit of 300 requests a minute is sensible for reading data. On a login form it allows over 400,000 password guesses a day from one address. On a "text me a code" button it lets a bot run up a large SMS bill overnight.

Counting by IP address alone is not enough here. Attackers spread guesses for one account across thousands of addresses, and each address stays under the limit.

## What good looks like

- Login, signup, password reset, one-time code checks and invite endpoints each have a specific low limit.
- Login and code checks are counted by account as well as by IP address.
- Endpoints that send email or SMS are limited per recipient and per sender.
- Endpoints that call a paid API or a language model, build exports or run heavy reports are limited per user.
- There is a daily ceiling on anything billed per use.
- A blocked login gives the same answer whether or not the account exists.

## How to verify

1. List the sensitive routes.

   ```bash
   git grep -nEi "login|signin|sign-in|signup|register|password|forgot|reset|otp|verify|magic|invite" -- "*route*" "*controller*" "*api*"
   git grep -nEi "twilio|sendgrid|resend|postmark|openai|anthropic|export|report" -- "*route*" "*controller*" "*api*"
   ```

2. For each route, find the limit that applies. If login is handled by a hosted service, read the limits in its dashboard.

3. Test login locally or on staging with a test account and wrong passwords.

   ```bash
   for i in $(seq 1 30); do
     curl -s -o /dev/null -w "%{http_code}\n" -X POST "$BASE_URL/login" \
       -H "Content-Type: application/json" \
       -d '{"email":"audit-test@example.com","password":"wrong-password"}'
   done | sort | uniq -c
   ```

   Rejections should start within about ten attempts.

4. Repeat from a second IP address against the same account. The account counter should still apply.

5. Do the same for password reset and one-time codes. Use a sandbox email or SMS provider so nothing real is sent.

6. Check the paid providers for a spending cap or daily quota.

## Evidence to capture

- A table of sensitive routes with limit, window and key.
- The number of failed logins allowed before the first rejection.
- The result from the second IP address.
- Spending caps on SMS, email and model providers.

## Verdict

- **Pass**: Every sensitive route has its own low limit, login is counted by account, and per-use services have a ceiling.
- **Partial**: Login is protected, but password reset, code checks or a paid endpoint only has the general limit, or limits are counted by IP address alone.
- **Fail**: Login or one-time code checks have no specific limit, or a public endpoint can trigger unlimited paid messages or calls.

## How to fix

Add a second limiter to these routes. These numbers are a reasonable start.

| Endpoint | Limit |
|---|---|
| Login | 5 failures per account and 20 per IP address, per 15 minutes |
| Password reset | 3 per account per hour |
| One-time code check | 5 attempts per code, then the code is void |
| Send SMS | 3 per phone number per hour, plus a daily total |
| Exports and model calls | A per-user daily quota |

Prefer a growing delay over a hard account lockout. A hard lockout lets anyone lock a customer out on purpose. Add a challenge such as Cloudflare Turnstile, or an equivalent, after a few failures.

## Exceptions

- A hosted login provider with its own brute force protection covers the login rows. Record the setting you saw.

## Ask the human

- "Which endpoints cost you money each time they are called?"
- "Is there a spending cap on your SMS and model providers?"

## References

- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP API6: Unrestricted Access to Sensitive Business Flows](https://owasp.org/API-Security/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows/)
