---
id: ACCESS-003
title: Production access holders meet a stricter security standard
question: "Would the laptop that can open your production database pass a security check today?"
summary: A written standard, stricter than the company default, covers the devices and accounts of everyone with production access, and each person has been checked against it.
severity: critical
stage: growth
scope: org
applies_when: []
automation: assisted
evidence: [human, saas, cloud, repo]
effort: m
group: Security requirements
related: [ACCESS-001, ACCESS-002, ADM-007]
origin: rodric
source: voice-note-07
---

## Why it matters

You cut production access down to two people. Attackers now need only one of two laptops. If one has no disk encryption, a reused password and a browser full of odd extensions, the short list bought you very little.

The standard has to be tested, not announced. A policy that says "devices must be encrypted" protects nothing if nobody has looked.

This item covers the few people with production access. Company-wide login rules belong to the identity and offboarding section.

## What good looks like

- A written standard exists for production access holders, and it asks for more than the normal one.
- Devices: full-disk encryption, automatic updates, a short auto-lock and endpoint protection.
- Accounts: a hardware key or passkey for the cloud console, a password manager, and no SMS codes.
- Access: only through Zero Trust or a VPN, from a known device.
- Each person was checked before they got access, and is checked again at least twice a year.
- Someone who fails loses access until it is fixed.

## How to verify

1. Get the list of people from ACCESS-002.

2. Find the written standard. Compare it with the company default. If the two are the same, it is not stricter.

3. Check devices from the management tool (Kandji, Jamf, Intune or similar). Export the posture of the devices these people use. Without such a tool, have each person run this and show the output on a call.

   ```bash
   # macOS
   fdesetup status
   softwareupdate --schedule
   sysadminctl -screenLock status

   # Linux: look for an encrypted volume under the root filesystem
   lsblk -o NAME,TYPE,MOUNTPOINT | grep -B1 -A2 crypt
   ```

4. Check the accounts. In AWS, the credential report shows who has MFA. An admin runs it.

   ```bash
   aws iam generate-credential-report
   aws iam get-credential-report --query Content --output text | base64 --decode \
     | cut -d, -f1,4,8,9,14
   ```

   The columns are user, password enabled, MFA active, and whether each access key is active. For Google Workspace, Okta or similar, read each person's sign-in methods in the admin console. Record the type, because a hardware key and an SMS code are very different.

5. Check that the rule is enforced. Look for an Access or conditional access policy that requires a managed device or a security key. With a volunteer, try from an unmanaged device. It should be refused.

6. Find the last check: date, who did it, and what happened to anyone who failed.

## Evidence to capture

- The standard's location and date.
- A table of people against requirements: met, not met, unknown.
- The policy that enforces it, or "trust only".
- The date of the last check and its outcome.

## Verdict

- **Pass**: The standard is written and stricter than the default, every holder was checked in the last six months, and all of them meet it.
- **Partial**: Everyone has disk encryption and strong MFA, but the standard is not written, the check is old, or nothing enforces it.
- **Fail**: Nobody has checked, any holder lacks disk encryption or MFA, or there is no standard at all.

## How to fix

Write half a page. With two people to cover, you can finish the first check this week.

```markdown
To hold production access you need:
- [ ] A company-managed device with disk encryption and automatic updates
- [ ] Two hardware keys (or passkeys) on the cloud, GitHub and identity accounts, SMS removed
- [ ] A password manager, with no production credential stored outside it
- [ ] Screen lock after 5 minutes at most
- [ ] No unapproved browser extensions in the profile used for production
Checked by: ____  Date: ____  Next check: ____
```

Do the check on a call, with the screen shared. Then enforce what you can: require a security key and a managed device in the policy that guards production.

## Exceptions

- A small team without device management can use the manual check. Record the date.
- A contractor on their own device should use a managed machine or a remote workspace for production, or not have the access.

## Ask the human

- "Who last checked the laptops of the people with production access, and when?"
- "What happens if someone fails the check?"
- "Does anyone with production access still use SMS codes?"
