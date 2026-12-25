---
id: SECRET-007
title: Any leaked secret can be replaced within an hour
question: "If your main API key leaked right now, how long until the old one stops working?"
summary: Each production secret has an owner and written steps to replace it, the app survives the change without downtime, and someone has done it for real in the last year.
severity: recommended
stage: growth
scope: [org, project]
applies_when: []
automation: assisted
evidence: [repo, cloud, runtime, human]
effort: m
group: Secret security
related: [SECRET-001, SECRET-004, GIT-018, IR-005]
origin: added
---

## Why it matters

A key leaks on a Friday evening. Everyone agrees it must be changed. Then the questions start. Who has the login for that provider? What else uses this key? Will changing it log out every customer? While you find out, the key works.

Teams put off changing old keys because they are afraid of what will break. That fear is the finding. If it scares you on a quiet Tuesday, it will be worse during an incident.

## What good looks like

- An inventory lists each production secret, what uses it, who owns it, and when it last changed.
- Each one has short steps to replace it.
- The app can accept an old and a new signing key at once, so nobody is logged out.
- Encrypted data can move to a new key without being lost.
- At least two people can sign in to each provider.
- The database password and one main API key have been replaced on purpose in the last year.

## How to verify

1. Find the inventory and the steps.

   ```bash
   git ls-files '*.md' | xargs grep -liE "rotat(e|ion|ing)|revoke.*key" 2>/dev/null
   ```

2. Check the age of each secret.

   ```bash
   aws secretsmanager list-secrets --query 'SecretList[].[Name,RotationEnabled,LastRotatedDate,LastChangedDate]' --output table
   for s in $(gcloud secrets list --project "$PROD_PROJECT" --format="value(name)"); do
     echo "$s $(gcloud secrets versions list "$s" --project "$PROD_PROJECT" --limit 1 --format='value(createTime)')"
   done
   ```

   A secret that has not changed since the project began is one nobody knows how to change.

3. Check that signing keys support an overlap. Look for a key id or a list of keys where tokens are verified.

   ```bash
   git grep -nEi "kid|previous_?(key|secret)|old_?(key|secret)|SECRET_KEY_FALLBACKS|key_?ring|rotated"
   ```

4. Do a drill on staging, with permission. Pick one API key and the database password. Follow the written steps, with somebody who did not write them. Time it from "go" to "the old value is refused". Watch for errors while you do it.

5. Prove the old value is dead. Use it once against the provider or database. It must be refused.

6. For the three most dangerous secrets, ask who can sign in to that provider right now. Look for a single name.

## Evidence to capture

- The inventory, or the list you had to build.
- The age of each production secret.
- Drill time, errors seen, and where the steps were wrong.
- Secrets with no owner, or with only one person who can change them.

## Verdict

- **Pass**: The inventory and steps exist, the drill took under an hour with no downtime, and the main secrets were changed in the last year.
- **Partial**: You can replace secrets, but it takes longer than an hour, causes a short outage, or the steps are in one person's head.
- **Fail**: Nobody knows what uses a given secret, or the team is afraid to change one, or a known leaked secret is still active.

## How to fix

Build the table first. It takes an afternoon.

| Secret | Used by | Owner | Replace by | Last changed |
|---|---|---|---|---|
| `prod/db/app` | api, worker | A, B | second DB user, switch, drop first | date |
| `prod/stripe` | billing | A, C | create new key, deploy, revoke old | date |

The safe order is always the same: create the new one, deploy it, confirm it is in use, revoke the old one. For databases, keep two app users and switch between them.

For signing keys, sign with the newest and accept both until old sessions expire.

```ts
const keys = [config.SESSION_KEY, config.SESSION_KEY_PREVIOUS].filter(Boolean);
const session = keys.map((k) => tryVerify(token, k)).find(Boolean);
```

Then put one drill a quarter on the calendar. Better still, remove the secret. Workload identity and short-lived tokens leave nothing to replace.

## Exceptions

- Fixed schedules for every secret are not required. Being able to do it fast matters more.
- In a real leak, a short outage is better than a working stolen key. Revoke first if data is at risk.

## Ask the human

- "Which secret would you be most afraid to change, and why?"
- "When did you last replace the production database password?"
