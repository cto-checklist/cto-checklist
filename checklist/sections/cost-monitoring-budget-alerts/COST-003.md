---
id: COST-003
title: Every paid tool has a budget and an owner
question: "What's your monthly SaaS spend, within $500?"
summary: One list names every paid tool and API with its expected cost, billing cycle, renewal date and owner. It matches what the company is really paying for.
severity: recommended
stage: growth
scope: org
applies_when: []
automation: assisted
evidence: [repo, saas, human]
effort: s
group: Tool budgets
related: [COST-001, COST-004, COST-005, COST-007, GDPR-011]
origin: expanded
---

## Why it matters

No single tool looks expensive. There are forty of them. Two do the same job, one was for a project that ended last year, and one bills for seats that belong to people who left. An annual contract renews on Tuesday and nobody knew.

The list pays for itself the first time you make it. It also feeds other work, because each entry is an account to secure, to offboard people from and to check for customer data.

## What good looks like

- One list covers cloud, hosting, databases, monitoring, developer tools, AI tools, design, support, email and analytics.
- Each entry has: purpose, owner, expected cost, billing cycle, renewal date and payment method.
- Usage-billed tools have an expected monthly range.
- The total matches the finance figures closely.
- Tools bought on personal cards and claimed as expenses are included.
- Somebody checks the list at least every quarter.

## How to verify

1. Ask where the list is. If it is in the repo, find it.

   ```bash
   git ls-files | grep -iE "vendor|tool|stack|subscription|cost|budget" | grep -iE "\.(md|csv|ya?ml)$"
   ```

2. Build a second list from the codebase.

   ```bash
   grep -hoE "^[A-Z0-9_]+(_KEY|_TOKEN|_SECRET|_DSN)" .env.example 2>/dev/null | sort -u
   grep -rhoE "uses: [^@ ]+" .github/workflows/ 2>/dev/null | sort -u
   ```

3. Ask finance for software charges over the last three months, plus the last 12 months of annual charges. This is the source that finds forgotten tools.

4. Compare the three lists. Count the tools that are paid for and not on the official list.

5. Pick five entries. For each one, ask the owner what it costs and why you need it. Check the answer against the last invoice.

6. For the three tools with the most seats, compare paid seats with people who used it in the last 30 days. Most admin pages show this.

## Evidence to capture

- The location of the list, its last update and its owner.
- Tools paid for, tools listed, and the names of the missing ones.
- Listed total against the finance total for one month.
- Paid seats and active seats for the sampled tools.

## Verdict

- **Pass**: The list covers at least 90% of tech spend found in finance records, each entry has an expected cost and an owner, and it was reviewed in the last quarter.
- **Partial**: The list exists but misses some tools, or costs are recorded without owners or renewal dates.
- **Fail**: There is no list, it only covers cloud, or nobody can say what the total is.

## How to fix

Start from the card statement. It takes about an hour.

| Tool | Purpose | Owner | Expected cost | Cycle | Renews | Paid with |
|---|---|---|---|---|---|---|
| Error tracker | Error reporting | Platform lead | $80 | monthly | n/a | company card |
| Design tool | UI design | Design lead | $1,800 | yearly | 2027-03-01 | company card |

Then cut:

1. Cancel anything nobody claims within two weeks. Export its data first.
2. Remove the seats of people who left.
3. Choose one tool where two overlap.
4. Put a reminder 45 days before each annual renewal. Many contracts need 30 days' notice to cancel.

Add one rule: a new paid tool gets a row on the list before the card is entered.

## Exceptions

- Founders with a handful of tools can keep this as a note. The renewal dates still matter.
- If finance already runs a spend tool that shows owners and renewals, use that instead of a second list.

## Ask the human

- "What do you think you spend on software each month? Let's compare it with the statement."
- "Which tools would you cancel tomorrow if someone asked?"
