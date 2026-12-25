---
id: SECRET-005
title: Each environment has its own secrets
question: "Would a staging breach give access to production data?"
summary: Production, staging and dev share no passwords, API keys or signing keys, and a credential from one environment is refused by the others.
severity: critical
stage: foundation
scope: [org, project]
applies_when: []
automation: assisted
evidence: [cloud, github, repo, human]
effort: m
group: Secret security
related: [ENV-006, ENV-008, ENV-010, SECRET-001, SECRET-006]
origin: expanded
legacy_ids: [SEC-005]
---

## Why it matters

Staging is easier to get into. More people have access, the code is newer, and nobody watches it at night. If staging holds a production key, then production is exactly as safe as staging.

Signing keys are the quiet version of this. If both environments sign sessions with the same key, a login made on staging can be valid in production. Someone makes themselves an admin on staging and walks straight in.

ENV-006 wants the same variable names in both places. This item wants different values behind them.

## What good looks like

- Every secret has a separate value in each environment.
- That includes database passwords, API keys, session and JWT signing keys, encryption keys and webhook secrets.
- Outside services have a separate account, project or key per environment.
- The secret manager separates environments by project, account or path, with different access rules.
- Staging cannot reach the production database over the network.

## How to verify

1. Check that the stores are separate.

   ```bash
   gcloud secrets list --project "$PROD_PROJECT" --format="value(name)" | sort
   gcloud secrets list --project "$STAGING_PROJECT" --format="value(name)" | sort
   gh api "repos/$OWNER/$REPO/environments" --jq '.environments[].name'
   gh secret list -R "$OWNER/$REPO"
   ```

   Repository-level GitHub secrets are available to every workflow. A production key belongs in the `production` environment instead.

2. Compare values without seeing them. Ask someone with access to run this for each secret. It prints only whether they match.

   ```bash
   a=$(gcloud secrets versions access latest --secret "$NAME" --project "$PROD_PROJECT" | shasum -a 256)
   b=$(gcloud secrets versions access latest --secret "$NAME" --project "$STAGING_PROJECT" | shasum -a 256)
   [ "$a" = "$b" ] && echo "$NAME: SAME" || echo "$NAME: different"
   unset a b
   ```

   Record the result and not the hashes. A hash of a weak password can be cracked.

3. Look at key prefixes in config checks. Many providers mark the mode in the key, such as `sk_test_` and `sk_live_`. Ask the owner to confirm the mode on each environment.

4. Test the signing keys. Create a session for a test user on staging and send it to production on a harmless route like `/api/me`. Get permission first. It must return 401.

5. Test the network. From a staging shell, with permission, try to open a connection to the production database host. It must time out or be refused.

   ```bash
   nc -vz -w 5 "$PROD_DB_HOST" "$DB_PORT"
   ```

## Evidence to capture

- How the manager separates environments.
- A table of secret names marked same or different.
- The result of the session test and the network test.
- Any shared secret and its reason.

## Verdict

- **Pass**: All values differ, a staging session is refused in production, and staging cannot reach the production database.
- **Partial**: Everything that reaches customer data is separate, but a named low-risk key is shared, or you could not run the comparison.
- **Fail**: A database password, signing key, cloud credential or live API key is shared between production and another environment.

## How to fix

Change the shared ones in order of damage: database, signing keys, cloud credentials, payment keys, then the rest. Give staging the new value, so production does not have to change unless its key was exposed more widely.

```bash
openssl rand -base64 48 | gcloud secrets versions add jwt-secret --project "$STAGING_PROJECT" --data-file=-
```

If many people could read the shared value on staging, treat production as leaked and replace that too.

Separate cloud projects or accounts per environment make this hold over time. Access rules then stop at the border, and nobody has to remember a naming scheme.

## Exceptions

- Some vendors sell one key per customer. Record it, limit it if the vendor allows, and ask for a second one.
- Dev environments may share one set of dev keys among themselves.

## Ask the human

- "If the staging database password leaked today, what else would it open?"
- "Which outside services have only one account for all environments?"
