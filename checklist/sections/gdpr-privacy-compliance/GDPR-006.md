---
id: GDPR-006
title: No tracking runs before consent
question: "What fires before a user clicks accept on your banner?"
summary: On a first visit from the EU or UK, no analytics, advertising or session recording tool loads or sets cookies until the visitor agrees. Server-side tracking follows the same choice.
severity: critical
stage: foundation
scope: project
applies_when: [eu-users]
automation: assisted
evidence: [repo, http, runtime, human]
effort: m
group: Consent management
related: [GDPR-007, GDPR-008, ANA-001, CSP-004, FEP-002]
origin: expanded
---

## Why it matters

Plenty of sites show a consent banner while the trackers are already running behind it. The banner is decoration. Anyone can open the browser's network tab and see it, including a regulator or a privacy group running an automated scan.

Server-side tracking makes this easier to miss. The browser looks clean, and the backend still forwards every event to the ad platform.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- Before any choice, the page loads only what it needs to work: login, cart, security and load balancing.
- Analytics, ads, session recording and A/B testing tools wait for consent.
- "Reject" is as easy to reach as "Accept", and nothing is ticked in advance.
- Tag Manager consent flags default to `denied` and update when the visitor chooses.
- The backend checks the stored choice before it sends events to outside tools.
- Rejecting has the same effect as ignoring the banner: no tracking.

## How to verify

1. List the trackers and any consent tooling in the code.

   ```bash
   grep -rnE "googletagmanager|google-analytics|gtag\(|fbq\(|connect\.facebook|hotjar|fullstory|clarity\.ms|cdn\.segment|@segment/|mixpanel|amplitude|posthog" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -30
   grep -rniE "consent|onetrust|cookiebot|osano|didomi|usercentrics|cookieyes" \
     --include="*.ts" --include="*.tsx" --include="*.js" --include="*.html" --include="*.php" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -30
   ```

2. Load the site in a clean browser and touch nothing. With Playwright installed:

   ```js
   // consent-check.mjs, run with: node consent-check.mjs "$BASE_URL"
   import { chromium } from "playwright";
   const browser = await chromium.launch();
   const context = await browser.newContext();
   const page = await context.newPage();
   const hosts = new Set();
   page.on("request", (r) => hosts.add(new URL(r.url()).hostname));
   await page.goto(process.argv[2], { waitUntil: "load" });
   await page.waitForTimeout(8000);
   console.log("hosts:", [...hosts].sort());
   console.log("cookies:", (await context.cookies()).map((c) => `${c.name} (${c.domain})`));
   await browser.close();
   ```

   Without Playwright, use a private window with the network and storage tabs open.

3. Go through every third-party host and every cookie. Mark each as strictly necessary or tracking. One tracking entry at this point is a failure.

4. Repeat after clicking "Reject". The list should not grow. Repeat after "Accept". The trackers should now appear, which proves the test can see them.

5. Many banners show only to EU visitors. Run the test from an EU or UK network location, or confirm how the site decides where a visitor is.

6. Read the server-side event code. Confirm it checks consent before it calls an analytics or ad API.

## Evidence to capture

- Hosts contacted and cookies set before any choice, after reject and after accept.
- The network location the test ran from.
- The consent tool and its default state.
- The file and line where the backend checks consent, or "no check found".

## Verdict

- **Pass**: Nothing beyond strictly necessary requests and cookies appears before consent or after rejection, and server-side tracking checks the same choice.
- **Partial**: The code gates trackers correctly but you could not test it from an EU location, or the server-side path could not be confirmed.
- **Fail**: Any tracker runs or sets a cookie before consent, rejecting changes nothing, the backend ignores the choice, or there is tracking with no consent step at all.

## How to fix

Set the default to denied before Tag Manager loads, then update it when the visitor chooses.

```html
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag("consent", "default", {
    ad_storage: "denied", ad_user_data: "denied",
    ad_personalization: "denied", analytics_storage: "denied"
  });
</script>
```

For tools that do not understand these flags, do not load the script until consent is given. Pass the choice to the backend with each event and drop events that lack it. Then turn the check from step 2 into a CI test, because the next marketing tag will break this again.

## Exceptions

- A site with no tracking and no non-essential cookies needs no banner.
- Google's "advanced" consent mode sends cookieless pings before consent. Record it and have a lawyer decide whether that is acceptable. Blocking the tag entirely is the safer choice.
- Some countries exempt limited first-party audience measurement. Note the rule you rely on.

## Ask the human

- "Which consent tool do you use, and has anyone checked that it blocks the tags?"
- "Who can add a tag in Tag Manager, and do they set its consent requirement?"

## References

- [Google: set up consent mode on websites](https://developers.google.com/tag-platform/security/guides/consent)
