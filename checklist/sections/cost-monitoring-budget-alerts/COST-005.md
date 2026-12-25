---
id: COST-005
title: Costs are assigned to an owner and reviewed every month
question: "Which team is responsible for that $8k AWS charge?"
summary: Each significant cost can be traced to a project or team through tags, separate accounts or a written split. A monthly review looks at the numbers and produces actions that get done.
severity: recommended
stage: growth
scope: org
applies_when: []
automation: assisted
evidence: [cloud, repo, human]
effort: m
group: Cost governance
related: [COST-003, COST-004]
origin: expanded
---

## Why it matters

The bill shows $8,000 for databases. Four teams use databases. Each one assumes the cost belongs to another. The test cluster from a finished project keeps running for two years, because no one is sure it is safe to turn off.

A cost with no owner never goes down. An owner and a monthly half hour are usually enough to change that.

## What good looks like

- At least 90% of cloud spend can be traced to a project or team.
- A short tagging rule exists, for example `project`, `environment` and `owner` on every resource.
- The rule is enforced where resources are created, so nobody has to remember it.
- Or each project has its own cloud account, which gives you the split for free.
- A monthly review compares spend with budget and last month.
- Each review produces actions with a name and a date, and past actions were completed.

## How to verify

1. Look for default tags in the infrastructure code.

   ```bash
   grep -rnE "default_tags|default_labels|\btags\s*=|\blabels\s*=" --include="*.tf" . | head -20
   grep -rnE "Tags\.of\(|defaultTags" --include="*.ts" --exclude-dir=node_modules . | head
   ```

2. Measure the untagged share. On AWS, group last month by the main tag. The row with an empty value after `$` is untagged spend.

   ```bash
   aws ce list-cost-allocation-tags --status Active
   aws ce get-cost-and-usage --time-period "Start=$START_DATE,End=$END_DATE" \
     --granularity MONTHLY --metrics UnblendedCost --group-by Type=TAG,Key="$TAG_KEY" \
     --query "ResultsByTime[].Groups[].[Keys[0],Metrics.UnblendedCost.Amount]" --output text
   ```

   A tag must be activated for cost allocation before it appears here. On Google Cloud, group the billing report by project or label.

3. Take the five largest lines on the bill. Ask who owns each one. The answer should take seconds.

4. Look for cost with no purpose: stopped machines with paid disks, unattached volumes, idle databases, old snapshots, and environments for finished projects. On AWS, for example:

   ```bash
   aws ec2 describe-volumes --filters Name=status,Values=available \
     --query "Volumes[].{id:VolumeId,gb:Size,created:CreateTime}"
   ```

   This covers one region. Repeat it for each region you use.

5. Ask for notes from the last three cost reviews. Follow one action from each to its result.

## Evidence to capture

- The method used: tags, accounts or a written split.
- The share of last month's spend with no owner.
- The five largest lines and their owners.
- Dates of the last three reviews, their actions and which were completed.
- Unused resources found, with their monthly cost.

## Verdict

- **Pass**: At least 90% of spend has an owner, the method is enforced, and monthly reviews led to completed actions.
- **Partial**: Most spend can be traced but tagging is voluntary, or reviews happen without recorded actions.
- **Fail**: Everything is one lump, tags exist on only some resources, or nobody reviews the costs.

## How to fix

1. Give each project and environment its own cloud account or project where you can. It is simpler than tagging and also safer.
2. Otherwise set tags in one place. In Terraform:

   ```hcl
   provider "aws" {
     default_tags {
       tags = { project = "store", environment = "production", owner = "platform" }
     }
   }
   ```

3. Tag the ten most expensive resources by hand today. That often covers most of the bill.
4. Book 30 minutes each month with a fixed agenda: top ten costs, biggest changes, unused things, last month's actions.
5. Finish every review with at least one thing to turn off, resize or accept in writing.

## Exceptions

- With one product and one team, attribution is already clear. The monthly review still applies.
- Shared costs, such as networking and support plans, can use a simple written split.

## Ask the human

- "Who would you call about the largest line on the last bill?"
- "What did the last cost review change?"
