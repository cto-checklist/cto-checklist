---
id: SUPPLY-006
title: Dependencies cannot run scripts at install unless approved
question: "How many packages run their own code on your laptop every time you type install?"
summary: Install-time scripts from dependencies are blocked by default. The few packages that need them are on a reviewed list in the repository.
severity: recommended
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, runtime, ci]
effort: s
group: Dependencies
related: [SUPPLY-001, SUPPLY-003, SUPPLY-005, DEP-006]
origin: added
---

## Why it matters

A package can ask to run a script while it is being installed. A few need this to build native code. Attackers like it for another reason: the script runs before anyone has imported the package, on a laptop or CI machine full of credentials.

Many of the large npm attacks worked this way. The victim did not have to use the package, only install it.

Blocking scripts does not make a bad package safe. Its code still runs once your app imports it. It does remove the easiest way in.

## What good looks like

- The package manager blocks dependency install scripts by default.
- A short list in the repository names the packages that may run them.
- An unapproved script fails the install or gives a visible warning. New ones get a review.
- The same rules apply in CI, in Docker builds and on laptops.
- Nobody has switched the protection off to make a warning go away.

## How to verify

1. Find the package manager's version and its policy.

   ```bash
   pnpm --version; npm --version
   grep -nE "allowBuilds|onlyBuiltDependencies|strictDepBuilds|dangerouslyAllowAllBuilds|allowScripts|ignore-scripts|allow-all-scripts|enableScripts|trustedDependencies" \
     package.json pnpm-workspace.yaml .npmrc .yarnrc.yml bunfig.toml 2>/dev/null
   ```

   The defaults differ:

   - pnpm 10 and later block scripts from dependencies.
   - npm 12 and later block them. Older npm versions run them all.
   - Bun blocks them, except for a built-in list of trusted packages.
   - For Yarn, run `yarn config get enableScripts` to see what applies.

2. List the packages that want to run a script.

   ```bash
   # npm lockfile
   jq -r '.packages | to_entries[] | select(.value.hasInstallScript) | .key' package-lock.json
   # pnpm, after an install
   pnpm ignored-builds
   ```

   Compare this with the approved list. For each approved package, ask what breaks without the script.

3. Check that CI and Docker use the same version and settings. A Dockerfile that copies only `package.json` can miss the policy in `pnpm-workspace.yaml` or `.npmrc`.

4. Prove it. In a container with no credentials, do a clean install in a copy of the project and read the output. A package with a script that is not on the list must be reported as blocked.

5. In Python, check for source packages. Building one runs its setup code. This command fails if any dependency has no prebuilt wheel.

   ```bash
   pip download --only-binary :all: --require-hashes -r requirements.txt -d /tmp/wheels
   ```

   In PHP, read `allow-plugins` in `composer.json`. A value of `true` lets every plugin run.

## Evidence to capture

- Package manager version in development, CI and Docker.
- The policy, with file and line.
- Packages that want to run scripts, marked approved or blocked.
- Install output that shows a script being blocked.

## Verdict

- **Pass**: Scripts are blocked by default in every place you install, and each approved package has a reason.
- **Partial**: They are blocked in one place but not another, or the approved list has packages nobody can explain.
- **Fail**: Any dependency can run a script at install, or the protection has been switched off for all packages.

## How to fix

Upgrading is the shortest route, because current pnpm and npm versions block scripts for you. Then approve what you need.

```yaml
# pnpm-workspace.yaml (pnpm 11)
allowBuilds:
  esbuild: true
  sharp: true
  core-js: false
```

In pnpm 10, use the list called `onlyBuiltDependencies`. Run `pnpm approve-builds` to choose packages from a prompt.

With npm 12, run `npm install-scripts approve`, which writes the `allowScripts` field in `package.json`. With an older npm that you cannot upgrade, put `ignore-scripts=true` in `.npmrc`, then run the build step of the packages that need it with `npm rebuild "$PACKAGE" --ignore-scripts=false`.

Setting `ignore-scripts=true` also skips your own project's `prepare` and `postinstall` steps. Call those directly in CI.

## Exceptions

- Go modules do not run code when they are downloaded. Mark this not applicable for a Go-only project.
- Rust build scripts and Ruby native extensions run as part of a normal build and cannot simply be blocked. Build in an environment with no secrets.

## Ask the human

- "Why does [package] need to run a script at install?"

## References

- [pnpm: build settings](https://pnpm.io/settings/build)
- [npm config: strict-allow-scripts](https://docs.npmjs.com/cli/v11/using-npm/config#strict-allow-scripts)
- [Bun: lifecycle scripts](https://bun.com/docs/pm/lifecycle)
