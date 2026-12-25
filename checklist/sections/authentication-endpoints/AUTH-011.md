---
id: AUTH-011
title: One customer cannot reach another customer's data
question: "What happens if a customer changes the id in the URL?"
summary: Every read, write and download checks that the record belongs to the caller, and an automated test proves that one account cannot reach another account's records.
severity: critical
stage: foundation
scope: project
applies_when: [http-api, user-accounts]
automation: auto
evidence: [repo, runtime]
effort: m
group: Endpoints
related: [AUTH-004, AUTH-007, API-003]
origin: added
---

## Why it matters

A customer opens `/invoices/1041`, changes it to `1042`, and sees someone else's invoice. They are logged in, so every login check passes. The query just never asked whose invoice it was.

This takes no skill to exploit, and a script can walk the whole table. You then have to tell every customer that their data was readable.

AUTH-007 checks that a route asks who you are and what role you have. This item checks that it asks whose record this is.

## What good looks like

- Every query for customer data is filtered by the caller's user or organisation id.
- That id comes from the session, never from the request.
- The filter lives in one shared layer or in database row-level security, not in each handler's memory.
- Someone else's record returns 404.
- The rule covers lists, search, exports, file downloads, updates, deletes and nested records.
- A test with two accounts runs in CI.

## How to verify

1. From the AUTH-006 route list, pick every route that takes an id: path, query string or body.

2. Read the query behind each. Look for lookups by id alone.

   ```bash
   git grep -nE "findUnique\(|findById\(|findByPk\(|get_object_or_404\(|\.objects\.get\(|\.find\(params|::find\("
   git grep -nEi "row level security|create policy" -- '*.sql'
   ```

   A lookup by id is fine only when an ownership check follows before anything is returned.

3. Create two local accounts, A and B, in different organisations. Create one record of each type as A.

4. Request A's records with B's session.

   ```bash
   while read -r method path; do
     code=$(curl -s -o /dev/null -w "%{http_code}" -X "$method" -b "$COOKIES_B" "http://localhost:$PORT$path")
     echo "$code $method $path"
   done < a-records.txt
   ```

   Every line must be 403 or 404. Use a local database, because the list includes writes.

5. As B, send a create or update with A's organisation id in the body. It must be ignored or refused. Then run B's lists, searches and exports and look for A's records.

6. Take the URL of a file A uploaded. Open it as B and with no session.

## Evidence to capture

- The routes tested and the status each returned to B.
- Any route that returned or changed A's data, with file and line.
- Where the ownership filter lives.
- The CI test that covers this, or "none".

## Verdict

- **Pass**: B could not read, change, list or download anything of A's, the filter is in a shared layer, and a CI test covers it.
- **Partial**: B was refused everywhere, but each handler does its own check, or no automated test exists.
- **Fail**: B reached any record or file that belongs to A.

## How to fix

Fix the leaking routes today, then make the mistake hard to repeat. Give handlers a data layer that already knows the caller.

```ts
export const invoicesFor = (orgId: string) => ({
  get: (id: string) =>
    db.query.invoices.findFirst({ where: and(eq(invoices.id, id), eq(invoices.orgId, orgId)) }),
});

const invoice = await invoicesFor(user.orgId).get(id);
if (!invoice) return c.notFound();
```

Postgres row-level security is a good second layer. It does not protect you if the app connects as the table owner or a superuser, because those skip the policies by default.

Serve private files through short-lived signed URLs issued after the ownership check. Random ids help a little, but they are not a permission check.

If a route was open in production, check the access logs for past use before you close the finding.

## Exceptions

- Records shared on purpose, such as public profiles or share links, are fine. List them.
- Staff access to customer records goes through the admin panel, with an audit trail (see ADM-004).

## Ask the human

- "`[route]` returned another account's record. Is this data meant to be shared?"
- "Can one user belong to several organisations? How does the app decide which one is active?"

## References

- [OWASP API1:2023 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)
