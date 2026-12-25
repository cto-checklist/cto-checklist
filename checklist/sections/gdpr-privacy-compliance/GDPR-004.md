---
id: GDPR-004
title: Deletion reaches every system that holds the data
question: "User deleted. Still in your CRM? Your analytics?"
summary: A data map lists every system holding personal data, and the deletion process covers each one by API call, a documented manual step or a stated expiry. Gaps such as backups are written down.
severity: critical
stage: foundation
scope: [org, project]
applies_when: [personal-data]
automation: assisted
evidence: [repo, runtime, saas, human]
effort: m
group: Right to be forgotten
related: [GDPR-001, GDPR-010, GDPR-011, RET-004, HA-003, ENV-010]
origin: expanded
---

## Why it matters

The user row is gone from the main database. The same person is still in the email tool, the CRM, the support desk, the analytics platform, the search index and a spreadsheet someone exported last spring. On Monday the email tool sends them a "we miss you" campaign.

You cannot delete what you have not listed. The data map is the part most teams skip, and without it every deletion is a guess.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- One data map lists each system, the personal data in it, the key used to find a person, and how to delete them.
- The map covers the database, cache, search index, object storage, data warehouse, logs, backups and every vendor.
- Deletion calls each vendor's API where there is one. Manual steps are on a checklist.
- Failed vendor calls are retried and visible. They do not fail silently.
- Logs and backups have a fixed expiry, and the map states it.
- After a backup restore, completed deletions are applied again.

## How to verify

1. Find the data map.

   ```bash
   grep -rliE "data (map|inventory|flow)|where .*(personal|user) data" \
     --include="*.md" --include="*.csv" --include="*.yaml" --include="*.yml" \
     --exclude-dir=node_modules . | head
   ```

2. Build your own list of systems from the code, then compare. Read the dependency manifest and the example environment file.

   ```bash
   grep -hoE "^[A-Z0-9_]+" .env.example 2>/dev/null | sort -u
   grep -hiE "stripe|braintree|sendgrid|postmark|mailchimp|resend|hubspot|salesforce|intercom|zendesk|segment|mixpanel|amplitude|posthog|sentry|datadog|algolia|elasticsearch|twilio" \
     package.json requirements*.txt pyproject.toml Gemfile composer.json go.mod 2>/dev/null
   ```

   Add tools that never appear in code, such as a CRM fed by a CSV upload. Ask the human for these.

3. Read the deletion code from GDPR-001. Tick off each system it reaches. Every system on your list with no matching step is a gap.

4. Prove it in staging or with sandbox vendor accounts. Create a test user, let the data sync, delete the user, then search for them in each vendor's dashboard.

5. Make one vendor call fail on purpose, for example with an invalid sandbox key. Confirm the failure is retried or raised to a person.

6. Check the expiry of logs and backups against what the map says.

## Evidence to capture

- The data map location and the date it was last updated.
- A table: system, holds personal data, covered by deletion, method.
- Systems you found that the map does not list.
- What happened when a vendor call failed.

## Verdict

- **Pass**: The data map is complete, deletion covers every system on it, a test user was gone everywhere you checked, and backup and log expiry is documented.
- **Partial**: Most systems are covered, with a named gap in a low-risk one, or coverage looks right in code and could not be proven.
- **Fail**: Only the main database is cleaned, there is no list of where data lives, or a vendor known to hold personal data is ignored.

## How to fix

Create the map first. A table in the repo is enough.

| System | Personal data | Lookup key | Deletion |
|---|---|---|---|
| Postgres | profile, orders | user id | job `erase-user` |
| Email tool | email, name | email | API call |
| Error tracker | user id, IP | user id | expires after 90 days |
| Backups | everything | none | expire after 35 days |

Then run deletion as a job with one idempotent step per system. Record each step's result in the request record. Delete the vendors that are looked up by email before you erase the email from your own database.

Some vendors offer a redaction feature instead of a plain delete. A payment processor may have to keep transaction records. Note that in the map.

## Exceptions

- Backups do not usually need to be edited in place. Let them expire on a fixed schedule, tell users in the privacy policy, and re-apply deletions after a restore. Confirm this approach with your lawyer.
- Truly anonymous aggregates can stay.

## Ask the human

- "Which tools hold customer data but are not connected through code? Think of CRM imports, spreadsheets and ad audiences."
- "If you restored last week's backup, how would you remove the people deleted since then?"
