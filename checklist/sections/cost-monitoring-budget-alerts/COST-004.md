---
id: COST-004
title: All tech costs are visible in one place, over time
question: "Where do you go to see last month's full tech spend?"
summary: A single dashboard, report or spreadsheet shows cloud and tool costs together, month by month for at least a year. A summary reaches the people who make decisions every month.
severity: recommended
stage: growth
scope: org
applies_when: []
automation: assisted
evidence: [cloud, saas, repo, human]
effort: m
group: Cost visibility
related: [COST-001, COST-003, COST-005, ANA-004]
origin: expanded
---

## Why it matters

The AWS bill went up 6% each month. Nobody noticed, because each month looked close to the last one. Over a year it doubled. A chart would have shown it by spring.

When costs sit in eight consoles and a card statement, nobody adds them up. Then an investor asks for your infrastructure cost per customer, and it takes a week to answer.

## What good looks like

- One place shows cloud and tools together. A maintained spreadsheet counts.
- It keeps at least 12 months of history, by month and by service.
- The figures are complete and match what finance paid.
- Someone receives a summary every month without asking for it.
- It shows cost next to one business number, such as cost per active customer or per order.

## How to verify

1. Ask the CTO to show you last month's total tech spend. Note how long it takes and how many screens it needs.

2. Check that raw cloud billing data is being exported. Google Cloud can export to BigQuery, and AWS can deliver detailed exports to S3. Look for the export in the billing console, or for queries that read it.

   ```bash
   grep -rniE "gcp_billing_export|cost_and_usage|billing[_-]?export" \
     --include="*.sql" --include="*.ts" --include="*.py" --include="*.tf" --include="*.yml" \
     --exclude-dir=node_modules . | head
   ```

3. Pull 12 months directly from the provider and compare with the dashboard. On AWS:

   ```bash
   aws ce get-cost-and-usage --time-period "Start=$START_DATE,End=$END_DATE" \
     --granularity MONTHLY --metrics UnblendedCost \
     --group-by Type=DIMENSION,Key=SERVICE --output json \
     | jq -r '.ResultsByTime[] | .TimePeriod.Start as $m | .Groups[]
         | [$m, .Keys[0], .Metrics.UnblendedCost.Amount] | @tsv'
   ```

4. Pick one month and compare the dashboard total with finance. A difference of more than about 5% needs an explanation, such as tax or credits.

5. Check that tools outside the cloud are included. Pick three from the inventory (COST-003).

6. Ask for the last three monthly summaries and who received them.

## Evidence to capture

- The place where costs are seen, and the time it took to answer the question.
- Months of history available.
- Dashboard total against finance total for one month.
- Dates and recipients of the last three reports.
- The three services that grew most over the period.

## Verdict

- **Pass**: One view covers cloud and tools, holds 12 months, matches finance, and a summary goes out at least monthly.
- **Partial**: The view covers cloud only, holds less history, or exists with no regular report.
- **Fail**: Costs are scattered across consoles and invoices, only the current month is visible, or people look only when something seems wrong.

## How to fix

Start with a spreadsheet: one row per tool, one column per month, filled in on the 3rd of each month. That is enough for a pass if someone keeps it up.

When it becomes tedious, automate:

1. Turn on the billing export today. Google Cloud's export mostly collects data from the day you enable it, so waiting loses history.
2. Load it into your warehouse. BigQuery is a good default.
3. Add tool costs from the inventory or from the accounting system.
4. Build one page in Metabase or an equivalent: total by month, top ten services, and biggest changes.
5. Schedule the page to be sent on the same day each month.

## Exceptions

- A company with one cloud account and a few tools can rely on the cloud's own cost page plus the tool list.
- If finance owns the report, that is fine. Engineering must be able to see it and break it down by service.

## Ask the human

- "What did you spend on tech last month, and what was it a year ago?"
- "Who outside engineering looks at this number?"

## References

- [Google Cloud: export billing data to BigQuery](https://cloud.google.com/billing/docs/how-to/export-data-bigquery)
