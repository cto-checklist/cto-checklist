---
id: TEST-004
title: End-to-end tests cover the paths that make money
question: "If checkout broke right now, how fast would you know?"
summary: Automated tests drive the real app through every business-critical journey, such as signup, login and payment. They run in CI before a release, and they pass.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, runtime, ci, human]
effort: m
group: Critical paths
related: [TEST-001, TEST-003, DEPLOY-001, MON-006, DOC-001]
origin: rodric
source: voice-note-09
---

## Why it matters

Every unit test can pass while checkout is broken. The button is hidden behind a banner, the API renamed a field, the payment script was blocked by a new security header. Only a test that behaves like a customer catches that.

You do not need this for everything. End-to-end tests are slow and need care. Spend them on the few journeys where a break costs money or makes people leave.

## What good looks like

- There is a written list of business-critical paths. Five to ten is normal.
- It includes how the business makes money, how people get in, and the main thing users come to do.
- Every path has at least one end-to-end test through the real interface: a browser, or HTTP calls for an API product.
- The tests run in CI before code reaches production, and a failure stops the release.
- They pass reliably. None of them is skipped or retried until green.

## How to verify

1. Get the list of critical paths. Look for it in the docs. If there is none, draft one from the routes and ask someone to confirm it.

   ```bash
   grep -rniE "critical (path|flow|journey)|user journey|checkout|onboarding" README.md CLAUDE.md AGENTS.md docs 2>/dev/null | head -20
   ```

2. Find the end-to-end tests.

   ```bash
   ls -d playwright.config.* cypress.config.* wdio.conf.* e2e tests/e2e cypress spec/system tests/Browser .maestro 2>/dev/null
   grep -nE '"[a-z:]*e2e[a-z:]*":|playwright|cypress' package.json
   npx playwright test --list     # Playwright only
   ```

3. Match each critical path to a test. Read the test. It must complete the journey, so a checkout test has to reach a paid order in the provider's test mode. Loading the page is not enough.

4. Run them locally or against staging. Never run them against production without permission.

   ```bash
   npx playwright test
   npx cypress run
   ```

5. Prove that they notice. Break one critical path in your local copy, for example by making the payment handler return an error. Run its test. It must fail. Undo the change.

6. Check CI. Confirm when they run, whether a failure blocks the release, and how often they fail.

   ```bash
   grep -rnE "playwright|cypress|e2e" .github/workflows .gitlab-ci.yml 2>/dev/null
   gh run list --workflow "$E2E_WORKFLOW" --limit 20
   ```

## Evidence to capture

- The list of critical paths and who confirmed it.
- A table of each path, its test file, and the result of the run.
- Paths with no test.
- What happened when you broke one on purpose.
- When the tests run, and their results in the last 20 CI runs.

## Verdict

- **Pass**: Every agreed critical path has a passing end-to-end test, the tests run before release and block it, and one failed when you broke its path.
- **Partial**: The main money path is covered, but another critical path is not, or the tests do not block a release.
- **Fail**: The main money path has no end-to-end test, or the tests are broken, skipped or never run.

## How to fix

1. Agree on the list. Ask "if this broke on a Friday night, would we want a phone call?"
2. Start with one test for the path that brings in the money. Playwright is a good default.

   ```ts
   test("a customer can buy a plan", async ({ page }) => {
     await page.goto("/pricing");
     await page.getByRole("button", { name: "Choose Pro" }).click();
     await signUp(page, `e2e+${Date.now()}@example.com`);
     await payWithTestCard(page);
     await expect(page.getByText("You are on the Pro plan")).toBeVisible();
   });
   ```

3. Run it on every pull request against a preview or a local stack, and make it required.
4. Add the other paths one at a time.
5. Fix or delete a flaky test within a day or two. People ignore a suite that fails at random.

## Exceptions

- A library or an internal script has no user journey. Its public API tests do this job.
- If a third party blocks automation, stop at the handoff and test your side of the callback separately.

## Ask the human

- "What are the three things users must always be able to do?"
- "When a critical path last broke, who noticed first, you or a customer?"
