---
id: SECRET-006
title: Few people and services can read production secrets
question: "How many people on your team can read the production database password?"
summary: Each service can read only the secrets it uses, only a few named people can read production values, and every read is recorded.
severity: recommended
stage: growth
scope: [org, project]
applies_when: []
automation: assisted
evidence: [cloud, github, repo, human]
effort: m
group: Secret security
related: [ACCESS-001, ACCESS-002, SECRET-001, SECRET-005, DB-009]
origin: expanded
legacy_ids: [SEC-006]
---

## Why it matters

You limit database access to two people. Then you look at the secret manager, and the whole engineering group can read the connection string. The short list was never real.

Services have the same problem. If the image resizer can read the payment key, then a bug in the image resizer is a payment incident.

ACCESS-002 counts who can reach production data. This item counts who can read the keys to it.

## What good looks like

- Only a few named people can read production values. Everyone else can see names at most.
- Each service runs under its own identity, with read access to its own secrets only.
- No service runs as a default or admin identity.
- Changing a secret and reading it are separate permissions.
- Reads by people are recorded, and someone would notice an odd one.
- Workflows in CI cannot read production secrets from an unreviewed branch.

## How to verify

1. List who can read production secrets. In Google Cloud, check both the project level and each secret.

   ```bash
   gcloud projects get-ancestors-iam-policy "$PROD_PROJECT" --format=json \
     | jq -r '.[].policy.bindings[]? | select(.role | test("secretmanager|roles/owner")) | .role as $r | .members[] | "\(.) \($r)"' | sort -u
   for s in $(gcloud secrets list --project "$PROD_PROJECT" --format="value(name)"); do
     echo "== $s"; gcloud secrets get-iam-policy "$s" --project "$PROD_PROJECT" --format=json | jq -r '.bindings[]?.members[]'
   done
   ```

   In AWS, test a real principal against a real secret.

   ```bash
   aws iam simulate-principal-policy --policy-source-arn "$PRINCIPAL_ARN" \
     --action-names secretsmanager:GetSecretValue --resource-arns "$SECRET_ARN" \
     --query 'EvaluationResults[].EvalDecision'
   ```

   In Kubernetes:

   ```bash
   kubectl auth can-i get secrets -n "$NAMESPACE" --as "$USER_EMAIL"
   ```

2. Expand every group to people and count them.

3. List each service's identity and what it can read. Look for the default service account, wildcards, and one identity used by many services.

   ```bash
   git grep -nEi "serviceAccountName|service_account|secretAccessor|GetSecretValue|secretsmanager:\*|roles/(owner|editor)" -- '*.tf' '*.yaml' '*.yml' '*.json'
   ```

4. Check CI. Read the protection on the production environment.

   ```bash
   gh api "repos/$OWNER/$REPO/environments/production" --jq '{rules: [.protection_rules[]?.type], branches: .deployment_branch_policy}'
   ```

   With no branch rule, anyone who can push a branch can write a workflow that prints the secret.

5. Test it. Ask an engineer who should not have access to read one harmless production secret. It must be refused. Then find that attempt in the audit log.

## Evidence to capture

- Number and names of people who can read production values.
- A table of services, identities, and how many secrets each can read.
- CI environment protection.
- The refusal test and its audit entry.

## Verdict

- **Pass**: A few named people can read production values, each service sees only its own, CI is restricted by branch, and reads are recorded.
- **Partial**: People are limited, but services share one identity, or CI has no branch rule, or reads are not recorded.
- **Fail**: Most engineers can read production secrets, or services run with owner or admin rights.

## How to fix

Start with people. Remove project-wide secret access and grant it to one small group. Engineers rarely need the value. They need the app to have it.

Then give each service its own identity, and grant access secret by secret.

```bash
gcloud secrets add-iam-policy-binding stripe-secret-key --project "$PROD_PROJECT" \
  --member "serviceAccount:billing@$PROD_PROJECT.iam.gserviceaccount.com" \
  --role roles/secretmanager.secretAccessor
```

In GitHub, move production secrets into the `production` environment, allow only the main branch, and require a reviewer.

Anyone who leaves the short list may still remember or have saved a value. Replace the important secrets after you cut access.

## Exceptions

- In a team of two or three, everyone may hold access. Write it down with the point at which it changes.
- Some hosting platforms show variables to every project member. Limit the members, and record the limit of the tool.

## Ask the human

- "Who needs to read a production secret with their own eyes, and how often?"
- "Can a developer print a production secret from a CI job on their own branch?"
