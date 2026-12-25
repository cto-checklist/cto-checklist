---
id: COST-001
title: Every cloud account has a budget with early alerts
question: "Would a 10x billing spike wake anyone up tonight?"
summary: Each cloud provider account has a budget amount and alerts at several points, such as 50%, 80% and 100%. The alerts reach people who read them and will act.
severity: critical
stage: foundation
scope: org
applies_when: []
automation: assisted
evidence: [cloud, repo, human]
effort: s
group: Cloud budgets
related: [COST-002, COST-004, COST-006]
origin: expanded
---

## Why it matters

A leaked key starts a fleet of GPU machines in a region you never use. A retry loop writes logs all weekend. Cloud providers let it happen, because spending more is what they sell. Without an alert you find out from the invoice, up to a month later.

A budget alert takes ten minutes to set up. It is also a cheap intrusion detector, since stolen credentials are often used to mine cryptocurrency.

## What good looks like

- Every active provider has a budget: the big clouds and also hosting, database and CDN platforms billed by use.
- The budget is a real number close to expected spend. A limit ten times too high never fires.
- Alerts fire at several points, for example 50%, 80% and 100%, plus a forecast alert if the provider offers one.
- Alerts go to at least two people or a watched channel, never one person's old inbox.
- Someone has seen a test or real alert arrive.

## How to verify

1. List the providers in use. Check the infrastructure code, then ask finance which cloud invoices they pay.

   ```bash
   grep -rnE "^\s*provider\s+\"" --include="*.tf" . | sort -u
   ```

2. **AWS**: list budgets, then read the alerts on each one. The first command does not show thresholds.

   ```bash
   ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
   aws budgets describe-budgets --account-id "$ACCOUNT_ID" \
     --query "Budgets[].{name:BudgetName,limit:BudgetLimit.Amount,actual:CalculatedSpend.ActualSpend.Amount}"
   aws budgets describe-notifications-for-budget --account-id "$ACCOUNT_ID" --budget-name "$BUDGET_NAME"
   ```

3. **Google Cloud**: budgets belong to the billing account.

   ```bash
   gcloud billing accounts list
   gcloud billing budgets list --billing-account="$BILLING_ACCOUNT_ID" --format=json
   ```

   Read `amount`, `thresholdRules` and `notificationsRule`.

4. **Azure**: list budgets for the subscription.

   ```bash
   az consumption budget list --subscription "$SUBSCRIPTION_ID"
   ```

5. For other platforms, open the billing or usage page in the dashboard and look for a spend alert.

6. Compare each budget with last month's bill. A budget far above normal spend will not warn you.

7. Find out who receives the alerts. Ask one recipient to show you the latest one. If none has ever arrived, lower a threshold for a day with permission, or create a small test budget.

## Evidence to capture

- Each provider and account, with its budget, last month's actual spend and thresholds.
- Accounts with no budget.
- Recipients, by role, and whether each address is still active.
- The date of the last alert someone received.

## Verdict

- **Pass**: Every active account has a realistic budget, at least one alert before 100%, and a recipient who confirmed they receive and read it.
- **Partial**: The main provider is covered but a smaller one is not, or the budget is set and nobody has confirmed the alerts arrive.
- **Fail**: The main provider has no budget, the only alert is at 100%, or alerts go to an inbox nobody reads.

## How to fix

Set the budget to about 120% of a normal month. Add alerts at 50%, 80% and 100% of actual spend and at 100% of forecast. Send them to a team channel and to two people.

```hcl
# Terraform, AWS
resource "aws_budgets_budget" "monthly" {
  name         = "monthly-total"
  budget_type  = "COST"
  limit_amount = "1200"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = ["alerts@example.com"]
  }
}
```

Repeat for every account, including the forgotten sandbox. Remember that a budget alert only sends a message. It does not stop the spending (COST-006).

## Exceptions

- A plan with a truly fixed price and no overage needs no alert. List it in the tool inventory (COST-003).
- Prepaid credits still need an alert. The spending is invisible until they run out.

## Ask the human

- "Which cloud accounts exist, including old experiments and ones on a personal card?"
- "Who gets the budget emails, and what did they do about the last one?"

## References

- [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
- [Google Cloud budgets and alerts](https://cloud.google.com/billing/docs/how-to/budgets)
