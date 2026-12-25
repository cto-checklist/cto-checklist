---
id: GDPR-009
title: Privacy policy is current and matches what the app does
question: "When was your privacy policy last updated?"
summary: A public privacy policy is easy to find, was reviewed in the last 12 months, contains the disclosures your lawyer says the law requires, and describes the data and vendors the app really uses.
severity: critical
stage: foundation
scope: org
applies_when: [personal-data]
automation: assisted
evidence: [repo, http, human]
effort: s
group: Privacy documentation
related: [GDPR-010, GDPR-011, GDPR-006]
origin: expanded
---

## Why it matters

The policy was copied from a template at launch. Since then the team added session recording, an ad pixel and an AI vendor. The policy still says "we do not share your data with third parties". That sentence is now a false public statement about your own product.

Customers' security teams read this page during a purchase. App stores and ad platforms check that it exists. It is often the first privacy document anyone outside sees.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- The policy is linked from every page footer, the sign-up form and any app store listing.
- It shows a last updated date, and someone has reviewed it within 12 months.
- It names the company, gives a contact address, and says what is collected and why.
- The vendors and data types it describes match the code.
- For EU and UK users, ask your lawyer whether it must also cover: legal basis for each purpose, retention periods, user rights, the right to complain to a supervisory authority, transfers outside the region, and the data protection officer if there is one.
- Adding a vendor or a new kind of data triggers an update.

## How to verify

1. Find the page and check that it loads without a login.

   ```bash
   for p in privacy privacy-policy legal/privacy policies/privacy-policy; do
     curl -s -L -o /dev/null -w "/$p -> %{http_code} %{url_effective}\n" "$BASE_URL/$p"
   done
   curl -s -L "$BASE_URL" | grep -oiE 'href="[^"]*privacy[^"]*"' | sort -u
   ```

2. Read the date on the page. If the policy lives in the repo, compare with its real history.

   ```bash
   git ls-files | grep -i privacy
   git log -3 --format="%ad %s" --date=short -- "$POLICY_FILE"
   ```

3. Read the whole policy. Tick each disclosure listed above as present or missing.

4. List the vendors and trackers the app uses (see GDPR-006 and GDPR-011). Check that each one, or its category, appears in the policy.

5. Look for statements that the code contradicts. Search the policy for "we do not", "never" and "only", then test each claim.

6. Check what shipped since the last update. New dependencies are a good hint.

   ```bash
   git log --since="$POLICY_DATE" --oneline -- package.json requirements.txt Gemfile composer.json go.mod
   ```

## Evidence to capture

- The policy URL and last updated date.
- The disclosure checklist with missing entries.
- Vendors or data types used by the app and absent from the policy.
- Any statement that is untrue, quoted.

## Verdict

- **Pass**: The policy is public, reviewed within 12 months, has every disclosure that applies to your users, and matches the app's real behaviour.
- **Partial**: The policy is broadly accurate but misses a named disclosure or a minor vendor, or its last review is older than 12 months with no material change since.
- **Fail**: There is no policy, it contradicts what the app does, or it omits a main purpose, a major vendor or several required disclosures.

## How to fix

1. Generate the facts first: data collected, purposes, vendors, retention. Take them from the processing records (GDPR-010) and the vendor list (GDPR-011).
2. Give the facts to a lawyer or a reputable policy service. Do not let an engineer or an AI agent publish legal text without that review.
3. Keep the policy in version control, so every change has a date and an author.
4. Add one line to the pull request template: "Does this collect new personal data or add a vendor?"
5. Put a yearly review in the calendar with a named owner.

## Exceptions

- With no EU, EEA or UK users, do not fail the policy for missing GDPR-only disclosures. Check it against the laws of the markets you serve.
- A product covered by its parent company's policy passes if that policy names the product or clearly includes it.

## Ask the human

- "Who reviews the privacy policy, and when did a lawyer last read it?"
- "Which tools or data types were added since the last update?"

## References

- [GDPR Articles 13 and 14, information to provide](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
