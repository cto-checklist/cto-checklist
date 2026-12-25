---
id: GDPR-005
title: Users can get a full, machine-readable copy of their data
question: "User asks for their data. How fast can you produce it?"
summary: A user can get a copy of their personal data as JSON or CSV, through the app or by request. The export covers everything you hold about them and only reaches the person it belongs to.
severity: critical
stage: foundation
scope: [org, project]
applies_when: [personal-data, eu-users]
automation: assisted
evidence: [repo, runtime, human]
effort: m
group: Data export
related: [GDPR-001, GDPR-003, GDPR-004, GDPR-010]
origin: expanded
---

## Why it matters

A user asks for a copy of their data. An engineer spends two days joining tables by hand, forgets the support tickets, and emails a zip file to an address nobody verified. That turns a routine request into a possible data breach.

Under the GDPR two rights usually apply. Ask your lawyer whether both cover your users. The right of access covers a copy of all personal data you hold. The right to portability covers the data the person gave you, in a machine-readable format they can take elsewhere. One good export serves both.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- An export exists, as a button in the app or a tested script behind a request process.
- The format is JSON or CSV. A PDF or screenshots do not count as machine-readable.
- It covers profile, content, activity, preferences, transactions and messages, including data held by vendors.
- The requester's identity is confirmed first.
- Download links need a sign-in or expire quickly, and exports are deleted after a few days.
- The export contains no other person's data and no internal secrets, such as password hashes.

## How to verify

1. Find the export code.

   ```bash
   grep -rniE "(export|download)[_-]?(my|user|account|personal)?[_-]?data|data[_-]?export|portability|takeout" \
     --include="*.ts" --include="*.tsx" --include="*.js" --include="*.py" --include="*.go" \
     --include="*.rb" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -30
   ```

2. Run an export for a test user who has data in every feature. Confirm it parses.

   ```bash
   jq -r 'keys[]' "$EXPORT_FILE"
   ```

3. Compare its contents with the schema. List each table that holds a user reference.

   ```sql
   -- PostgreSQL or MySQL
   select table_name, column_name
   from information_schema.columns
   where column_name in ('user_id', 'customer_id', 'account_id', 'email')
   order by table_name;
   ```

   Each table should be in the export or have a written reason for being left out. Do the same for the vendors in the data map (GDPR-004).

4. Search the file for things that must not be there.

   ```bash
   grep -ciE "password|secret|token|hash" "$EXPORT_FILE"
   ```

   Read any hits by hand. Check shared content such as message threads for other people's details.

5. Request the export while signed in as a second test user, using the first user's id or download link. It must be refused.

6. If the process is manual, ask the owner to run it once for a test user and time it.

## Evidence to capture

- How an export is requested, and its format.
- Tables and vendors covered, and those missing.
- The response when another user tried to fetch the export.
- The time taken from request to file.

## Verdict

- **Pass**: The export runs, is JSON or CSV, covers every personal data source or explains the omission, and is only available to the right person.
- **Partial**: The export works but misses a named data source, or a manual process is documented but has never been run.
- **Fail**: There is no way to export, the output is only the basic profile, the format is not machine-readable, or another user can download it.

## How to fix

Write one function per data source that takes a user id and returns plain objects. Run them in a background job, write a single JSON file to private storage, and show the link only to the signed-in user.

```ts
const sources = { profile, orders, messages, preferences, consents };
const entries = await Promise.all(
  Object.entries(sources).map(async ([name, load]) => [name, await load(userId)]),
);
await storage.put(`exports/${requestId}.json`, JSON.stringify(Object.fromEntries(entries), null, 2));
```

Pick columns explicitly, so a new secret column never leaks into exports. Add a test that fails when a new table with a user reference is missing from the list. Start with an internal script and add the button later.

## Exceptions

- With no EU, EEA or UK users this item does not apply as written. Several other laws have a similar right, so confirm for your markets.
- You may withhold parts that would expose another person or a trade secret. Tell the requester what was withheld.

## Ask the human

- "Has anyone asked for their data? How long did it take, and what did you send?"
- "How do you confirm that the person asking is the account owner?"

## References

- [GDPR Articles 15 and 20, access and portability](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
