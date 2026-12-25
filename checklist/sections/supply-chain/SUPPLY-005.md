---
id: SUPPLY-005
title: New dependency versions wait before you install them
question: "A popular package was hijacked an hour ago. Would your next update install it?"
summary: The package manager and the update bot ignore versions that are only hours or days old. Urgent security fixes have a quick, deliberate way through.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, runtime]
effort: s
group: Dependencies
related: [SUPPLY-001, SUPPLY-006, DEP-001, DEP-002, DEP-006]
origin: added
---

## Why it matters

When an attacker takes over a popular package, the bad version is usually found and removed within hours. The people who get hurt are the ones who installed it in that window. An update bot that opens a pull request minutes after a release puts you right in it, because CI installs the package before anyone reads the change.

Waiting a few days costs almost nothing. Other people find the problem first.

DEP-002 checks that updates happen. This item adds a short delay before they do.

## What good looks like

- The package manager has a minimum release age. It applies to indirect dependencies too.
- The update bot has the same delay or a longer one.
- Three to seven days is a good default. One day is the least that counts.
- Security fixes can skip the wait for one named package, with a review.
- Exceptions are a short list of names, such as your own packages. There is no blanket wildcard.

## How to verify

1. Find the package manager and its exact version. The setting exists only in newer versions.

   ```bash
   grep -n '"packageManager"' package.json
   pnpm --version; npm --version
   ```

2. Find the setting.

   ```bash
   grep -nE "minimumReleaseAge|min-release-age|npmMinimalAgeGate|exclude-newer" \
     pnpm-workspace.yaml .npmrc .yarnrc.yml bunfig.toml uv.toml pyproject.toml 2>/dev/null
   ```

   | Tool | Setting | Unit |
   |---|---|---|
   | pnpm 10.16 or later | `minimumReleaseAge` in `pnpm-workspace.yaml` | minutes |
   | npm 11.10 or later | `min-release-age` in `.npmrc` | days |
   | Yarn 4 | `npmMinimalAgeGate` in `.yarnrc.yml` | duration, such as `3d` |
   | Bun | `minimumReleaseAge` under `[install]` in `bunfig.toml` | seconds |
   | uv | `exclude-newer` under `[tool.uv]` | duration, such as `7 days` |

   Check the unit with care. A `7` means a week in npm and seven minutes in pnpm. Recent pnpm versions wait one day by default, but fall back to a newer version when nothing older fits. Setting the value yourself makes the rule strict.

3. Check the update bot.

   ```bash
   grep -n -A6 "cooldown" .github/dependabot.yml
   grep -rn "minimumReleaseAge" renovate.json .github/renovate.json 2>/dev/null
   ```

   Dependabot waits three days for version updates even with no setting. Its security updates do not wait.

4. Prove it. Find a package with a version released in the last few hours, then ask for that exact version in a throwaway copy of the project.

   ```bash
   npm view "$PACKAGE" time --json | tail -5
   pnpm add "$PACKAGE@$NEW_VERSION" --lockfile-only
   ```

   The command should refuse. For npm, use `npm install "$PACKAGE@$NEW_VERSION" --package-lock-only`.

5. Look back at the last three dependency updates. Compare each version's release time with the date it was merged.

## Evidence to capture

- Tool version, setting, value and unit.
- The update bot's delay.
- Output from the attempt to install a new version.
- Age at merge for the last three updates.

## Verdict

- **Pass**: The package manager and the update bot both wait at least one day, and an attempt to install a newer version is refused.
- **Partial**: Only the bot waits, the package manager relies on a default that can fall back, or the setting could not be tested.
- **Fail**: A version published minutes ago can be installed by a bot or a normal update, or the unit is wrong and the delay is only minutes.

## How to fix

With pnpm, our preference:

```yaml
# pnpm-workspace.yaml
minimumReleaseAge: 4320 # minutes, so 3 days
minimumReleaseAgeExclude:
  - "@your-org/*"
```

With npm:

```ini
# .npmrc
min-release-age=3
```

With Dependabot, set `cooldown` with `default-days: 7` in each `updates` entry. In Renovate, set `minimumReleaseAge` to `"7 days"`.

Upgrade the package manager first if it is too old, because an old version ignores the setting without an error. For an urgent fix, exclude that one package and version, merge it, then remove the line.

## Exceptions

- Your own packages can skip the wait, if only your team can publish under that scope.
- If your tool has no such setting, a delay in the update bot plus a frozen lockfile (SUPPLY-001) covers most of the risk. Mark it partial.

## Ask the human

- "How would you ship an urgent security fix that was released an hour ago?"

## References

- [pnpm: mitigating supply chain attacks](https://pnpm.io/supply-chain-security)
- [npm config: min-release-age](https://docs.npmjs.com/cli/v11/using-npm/config#min-release-age)
- [Dependabot options: cooldown](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference#cooldown-)
