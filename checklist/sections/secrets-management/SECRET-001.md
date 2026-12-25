---
id: SECRET-001
title: Secrets live in a secret manager
question: "Where are your production secrets stored right now?"
summary: Every production secret is held in a secret manager or an equivalent, which controls who can read it, records access, and lets you replace a value in one place.
severity: critical
stage: foundation
scope: [org, project]
applies_when: []
automation: assisted
evidence: [repo, ci, cloud, human]
effort: m
group: Secret storage
related: [SECRET-002, SECRET-003, SECRET-006, SECRET-007]
origin: rodric
source: voice-note-21
legacy_ids: [SEC-001]
---

## Why it matters

Ask where the production database password is, and listen. "In the manager" is one answer. The usual one is "in the manager, and in the old `.env`, and in a chat message from March, and Sam has it".

Every copy is a place it can leak from. When it does leak, you have to find all of them before you can change it, and the one you miss takes the app down.

## What good looks like

- One system is the source of truth for production secrets.
- It controls access per person and per service.
- It records who read or changed a secret, and when.
- Changing a value there is enough to change it everywhere.
- CI reads from it, or uses short-lived credentials and stores nothing.
- No secret is kept in chat, email, a wiki or a shared document.

## How to verify

1. Find what the project uses.

   ```bash
   git grep -nEi "secret-?manager|secretsmanager|ssm.*parameter|vault|doppler|infisical|1password|op://|secretKeyRef|external-?secrets|sops|--set-secrets"
   git grep -nE "secrets\.[A-Z0-9_]+" -- '.github/workflows/*'
   ```

2. List the secrets the app needs. Use `.env.example` and the config module.

3. List the names in the manager. Names only.

   ```bash
   gcloud secrets list --project "$PROD_PROJECT" --format="table(name,createTime)"
   aws secretsmanager list-secrets --query 'SecretList[].[Name,LastChangedDate,LastRotatedDate]' --output table
   ```

   For a hosting platform, list the variables in its dashboard.

4. Compare the two lists. For each secret in step 2 that is missing from step 3, find out where it does live.

5. Look for hardcoded values in code and config. SECRET-004 runs the full scan.

6. Check that reads are recorded. In AWS, CloudTrail records `GetSecretValue`. In Google Cloud, data access audit logs are off by default, so check that they are on.

   ```bash
   gcloud projects get-iam-policy "$PROD_PROJECT" --format=json \
     | jq '.auditConfigs[]? | select(.service=="secretmanager.googleapis.com" or .service=="allServices")'
   ```

7. Ask two engineers, separately, how they would get a production key. If either says "I'd ask someone to send it", copies exist outside the manager.

## Evidence to capture

- The manager in use and how the app gets values from it.
- Needed secrets next to stored secrets, by name, with the gaps.
- Other places a secret was found.
- Whether reads are recorded, and where.

## Verdict

- **Pass**: Every production secret is in the manager, access is controlled and recorded, and no other copies are known.
- **Partial**: Production secrets are encrypted in the hosting platform's own store with limited access, but reads are not recorded, or a few named secrets live elsewhere.
- **Fail**: Production secrets live in files, code, chat, a shared document or someone's head.

## How to fix

Use the manager your cloud already has: Google Secret Manager or AWS Secrets Manager. Doppler, Infisical, 1Password and Vault are good equivalents. Do not build one.

1. List every secret, its owner, and where it lives today.
2. Create each one in the manager under a clear name, such as `prod/payments/stripe-secret-key`.
3. Point the deploy at the manager (see SECRET-002) and release.
4. Issue a new value for each secret and revoke the old one. Old copies are then useless, so you do not have to hunt them down.

Step 4 is the one people skip. Without it, every old copy still works.

For CI, use OpenID Connect to get short-lived cloud credentials, so there is no long-lived key to store.

## Exceptions

- A small app on a managed platform can use the platform's encrypted variables as its manager. Record who can view them.
- Local development keys for sandbox accounts can live in a local `.env` (see GIT-002).

## Ask the human

- "Where would I find the production database password, if I were allowed to?"
- "Is any secret known only to one person?"
