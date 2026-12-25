---
name: cto-fix
description: Fix items that failed a CTO Checklist audit, one at a time, then re-audit them. Use when the user says "fix the audit findings", "fix GIT-005", "work through the critical failures", or asks what to fix first after an audit.
---

# Fix audit findings

An audit found problems. Your job is to fix them in the audited codebase, prove each fix, and update the audit. This skill changes code, so it only runs when the user asks for it.

## 1. Pick what to fix

From the audit workspace:

```bash
cto-checklist score <target>            # critical failures and "fix next", in order
```

That order is deliberate: most important first, then least work. Propose the top few to the user and let them choose. Do not start a fix they have not agreed to.

Some findings are not yours to fix: anything that needs a paid service, production access, a policy decision or a person's time. Say so, write down what the human needs to do, and move on.

## 2. For each item

1. Read the item and the recorded finding.

   ```bash
   cto-checklist show <ID>
   cat audits/<target>/<date>/<ID>.md
   ```

2. Work in the audited repository, on a branch. Never commit to its default branch.

   ```bash
   git -C <code path> switch -c fix/<id-lowercase>-<short-name>
   ```

3. Make the smallest change that turns the verdict into a pass. Follow the item's "How to fix" and the project's own conventions. Add or update tests when the item is about behaviour.
4. Prove it. Run the item's "How to verify" steps again and capture the output. Run the project's tests and linter.
5. Commit with a message that names the item: `fix: add deep health endpoint (HEALTH-002)`.
6. Re-audit just that item, so the audit shows the new state with fresh evidence:

   ```bash
   cto-checklist prompt <target> --items <ID>     # follow it, write the new result
   cto-checklist validate <target>
   ```

   Record the new result under today's date. Keep the old result files. History is the point.

## 3. Hand over

Open a pull request per fix, or one per section if the fixes are small and related. Only open or push when the user asks. In the description, say which checklist item it fixes and paste the before and after evidence.

Finish with `cto-checklist diff <target>` and tell the user what moved, what is still failing, and what is waiting on them.

## Do not

- Do not mark an item as passing without re-running its verification.
- Do not weaken a check to get a pass (lowering a coverage threshold, deleting a failing test, adding an ignore rule).
- Do not touch production, rotate real secrets or change cloud settings. Write the steps for a human instead.
- Do not create waivers. If the user decides to accept a risk, they run `cto-checklist waive`.
