---
id: COST-002
title: Unusual spending raises an alert within a day
question: "What if costs tripled overnight? When would you know?"
summary: Anomaly detection watches cloud spend for sudden changes, and every service billed by usage has its own alert. A spike early in the month is caught before it reaches a budget threshold.
severity: recommended
stage: growth
scope: org
applies_when: []
automation: assisted
evidence: [cloud, saas, repo, human]
effort: s
group: Anomaly detection
related: [COST-001, COST-003, COST-006, IDS-002]
origin: expanded
---

## Why it matters

Your monthly budget is $10,000 and the first alert is at 50%. On the 2nd of the month a bug triples the daily cost, from $300 to $900. The alert fires around the 7th. By then the bug has cost thousands.

Fixed thresholds compare against a total. Anomaly detection compares today with a normal day, so it sees the change quickly. It matters most for services billed per call, where one loop can spend a month's money overnight.

## What good looks like

- The cloud provider's anomaly detection is on, or a tool does the same job.
- Its alerts reach the same watched place as the budget alerts.
- There is a list of services billed by usage, with the likely cause of a spike for each.
- Each high-risk one has a usage alert: AI models, SMS, email, bandwidth, serverless and logs.
- The time from spike to alert is about a day or less.

## How to verify

1. **AWS**: check for monitors and for someone subscribed to them. A monitor with no subscription tells nobody. Each Cost Explorer API request costs a small fee.

   ```bash
   aws ce get-anomaly-monitors
   aws ce get-anomaly-subscriptions
   ```

2. **Google Cloud and Azure**: open the billing section of the console and find the anomaly view. Check whether it notifies anyone or only shows a chart.

3. List the services billed by usage. Search the code for the common ones.

   ```bash
   grep -rliE "openai|anthropic|bedrock|vertexai|twilio|vonage|sendgrid|postmark|resend|mapbox|maps\.googleapis" \
     --include="*.ts" --include="*.js" --include="*.py" --include="*.go" --include="*.rb" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -30
   ```

4. For each one, open its dashboard and look for a usage alert. Fill in a table: service, what drives the cost, alert set, who receives it.

5. Look at real history. Plot daily spend for the last 90 days and find the largest jump.

   ```bash
   aws ce get-cost-and-usage --time-period "Start=$START_DATE,End=$END_DATE" \
     --granularity DAILY --metrics UnblendedCost \
     --query "ResultsByTime[].[TimePeriod.Start,Total.UnblendedCost.Amount]" --output text
   ```

   Ask when the team noticed that jump and how.

## Evidence to capture

- Anomaly monitors, their thresholds and their recipients.
- The table of usage-billed services with alert status.
- The largest daily jump in 90 days, and when someone noticed.

## Verdict

- **Pass**: Anomaly alerts are on and reach a watched place, and every high-risk usage-billed service has its own alert.
- **Partial**: Cloud anomaly detection is on, but a named usage-billed service has no alert, or detection only shows in a console with no notification.
- **Fail**: Only monthly thresholds exist, nobody knows which services bill by usage, or a past spike was found on the invoice.

## How to fix

1. Turn on the provider's own detection first. AWS Cost Anomaly Detection is free to use. Create a monitor for all services and subscribe the team channel.
2. For each usage-billed vendor, set the alert in its dashboard at about twice a normal day.
3. If a vendor has no alerts, record usage yourself. Count calls and cost per day in your metrics system, and alert when a day is over twice the recent average.
4. Attach the first question to each alert: "what shipped today?"

Vantage, CloudHealth or an equivalent helps once you have several clouds. Start without one.

## Exceptions

- Below a few hundred dollars a month, budget alerts from COST-001 are enough, provided usage-billed services have a hard limit (COST-006).
- Planned jumps, such as a load test or a migration, should be announced so the alert is expected.

## Ask the human

- "What was your last surprise charge, and how did you find it?"
- "Which feature could cost the most if it were called in a loop?"

## References

- [AWS Cost Anomaly Detection](https://docs.aws.amazon.com/cost-management/latest/userguide/manage-ad.html)
