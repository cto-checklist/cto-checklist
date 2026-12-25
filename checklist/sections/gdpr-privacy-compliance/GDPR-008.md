---
id: GDPR-008
title: Withdrawing consent is as easy as giving it
question: "Withdrawing consent: easier or harder than giving it?"
summary: Visitors can reopen their privacy choices from any page and change them in a click or two. Once they withdraw, tracking stops in the browser, on the server and in outside tools.
severity: critical
stage: foundation
scope: project
applies_when: [eu-users]
automation: assisted
evidence: [repo, http, runtime]
effort: s
group: Consent management
related: [GDPR-006, GDPR-007, EMAIL-007]
origin: expanded
---

## Why it matters

The banner takes one click to accept and then disappears forever. A visitor who changes their mind has to find an email address and write to support. The GDPR says withdrawing consent should be as easy as giving it. Ask your lawyer whether your banner meets that.

A second failure is harder to see. The settings page saves the new choice, but the scripts already loaded keep running, the old cookies stay, and the backend still sends events.

This check covers engineering practice. It is not legal advice. Ask your lawyer which rules apply to you.

## What good looks like

- A link such as "Cookie settings" sits in the footer of every page, or an icon stays on screen.
- Signed-in users can also change their choices in account settings.
- Withdrawing takes about as many clicks as accepting did, with no login wall and no support ticket.
- After withdrawal no new tracking requests leave the page, and the tracking cookies you can control are removed.
- Server-side tracking stops for that person.
- Marketing emails have a working unsubscribe link that needs no login.

## How to verify

1. Find the entry point in the code.

   ```bash
   grep -rniE "(cookie|privacy|consent)[ _-]?(settings|preferences|choices|center|centre)|manage (cookies|consent)|unsubscribe" \
     --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" --include="*.vue" \
     --include="*.html" --include="*.php" --include="*.erb" \
     --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=dist . | head -20
   ```

2. Open the site in a private window. Count the clicks needed to accept all tracking.

3. Go to three other pages, including one deep inside the site. Find the settings link on each. Count the clicks needed to withdraw everything.

4. After withdrawing, open the network and storage tabs. Reload and click around. No tracking request should appear, and analytics cookies such as `_ga` should be gone.

5. Check the server side. Perform an action that normally produces an event. Confirm the event is dropped or marked as not consented.

6. Confirm the stored record (GDPR-007) shows the withdrawal with a new timestamp.

7. Take a marketing email sent to a test address. Click unsubscribe. It should work without signing in. Check that the address is suppressed in the sending tool.

## Evidence to capture

- Where the settings link appears and on which pages it is missing.
- Clicks to accept and clicks to withdraw.
- Tracking requests and cookies before and after withdrawal.
- The result of the unsubscribe test.

## Verdict

- **Pass**: Choices can be reopened from any page, withdrawal is about as easy as acceptance, and tracking verifiably stopped in the browser and on the server.
- **Partial**: Withdrawal works but the link is missing on some pages, or leftover cookies remain although no tracking requests are sent.
- **Fail**: There is no way to change the choice, it requires contacting support or clearing cookies, or tracking continues after withdrawal.

## How to fix

Most consent tools expose a function or link that reopens the banner. Put it in the shared footer so every page gets it.

When a choice is withdrawn:

1. Update the consent flags to `denied` and store a new consent record.
2. Delete the tracking cookies you set. Match the original domain and path, or the browser keeps them.
3. Reload the page. Scripts already in memory cannot be unloaded reliably.
4. Update the server-side flag for signed-in users.

Add a browser test that accepts, withdraws, reloads and asserts that no tracking host was contacted.

## Exceptions

- A site that uses no consent-based tracking or marketing has nothing to withdraw. Mark it not applicable.
- Transactional email, such as a receipt or password reset, does not need an unsubscribe link.

## Ask the human

- "How does someone who clicked accept last month change their mind?"
- "After a withdrawal, do you also stop sharing that person with ad platforms, for example in custom audiences?"

## References

- [GDPR Article 7(3), withdrawal of consent](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
