---
id: SUPPLY-001
title: Lockfile is committed and CI refuses to change it
question: "Did production install the same packages you tested, or whatever was newest that minute?"
summary: The lockfile is in git and every CI and image build installs from it in a mode that fails on a mismatch. No build step resolves a fresh version by itself.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, runtime]
effort: s
group: Dependencies
related: [SUPPLY-005, SUPPLY-006, DEP-001, DEP-002, DEP-006, GIT-001]
origin: added
---

## Why it matters

Your manifest says `^4.2.0`. That means "4.2.0 or anything newer in version 4". Without a lockfile, each build picks the newest match. A build on Tuesday can contain code that nobody on your team has seen, with no commit to show for it.

That is how a hijacked release reaches companies that changed nothing. It also causes the plain version of the problem: tests pass, production breaks, and the only difference is a package three levels down.

DEP-001 and DEP-002 check that packages are kept up to date. This item checks that a build uses exactly the versions you chose.

## What good looks like

- One lockfile per project or workspace is committed.
- CI, Docker builds and deploy platforms install in frozen mode.
- A manifest change without a lockfile change fails the build.
- Tools used in CI have a fixed version too. There is no `npx tool@latest`, and no script piped from the internet into a shell.
- Lockfile changes are visible in review.

## How to verify

1. Find the lockfiles that git tracks, and check that none is ignored.

   ```bash
   git ls-files | grep -E '(^|/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|uv\.lock|poetry\.lock|Pipfile\.lock|Gemfile\.lock|composer\.lock|go\.sum|Cargo\.lock)$'
   git check-ignore -v pnpm-lock.yaml package-lock.json yarn.lock bun.lock uv.lock poetry.lock Gemfile.lock composer.lock
   ```

2. Find every install command in CI, Dockerfiles and platform config.

   ```bash
   grep -rnE "npm (ci|install|i)( |$)|pnpm (install|i)( |$)|yarn( install|$)|bun install|pip install|uv sync|poetry install|bundle install|composer (install|update)|npx |pnpm dlx|curl .*\| *(sudo )?(ba)?sh" \
     .github .gitlab-ci.yml .circleci Dockerfile* docker-compose*.yml railway.* render.yaml vercel.json 2>/dev/null
   ```

   Look at the CI log too, because the platform may run its own install command.

3. Compare each one with the frozen form.

   | Tool | Frozen install |
   |---|---|
   | pnpm | `pnpm install --frozen-lockfile` (already the default in CI) |
   | npm | `npm ci` |
   | Yarn 2 or later | `yarn install --immutable` |
   | Bun | `bun install --frozen-lockfile` |
   | uv | `uv sync --locked` |
   | pip | `pip install --require-hashes -r requirements.txt` |
   | Bundler | `bundle install` with `BUNDLE_FROZEN=true` |

4. Run it in a fresh clone, inside a container or VM with no credentials.

   ```bash
   git clone --depth 1 "$REPO_URL" /tmp/lock-check && cd /tmp/lock-check
   pnpm install --frozen-lockfile && git status --short
   ```

   The install should succeed and leave no changed files.

5. Prove that it refuses a mismatch. In the same throwaway clone, add a dependency to the manifest only and install again. It must fail.

   ```bash
   npm pkg set dependencies.is-odd=3.0.1
   pnpm install --frozen-lockfile; echo "exit code: $?"
   ```

## Evidence to capture

- The lockfiles in git.
- Every install command, with file and line, marked frozen or not.
- Output from the clean install and from the mismatch test.
- Tools fetched at build time without a fixed version.

## Verdict

- **Pass**: The lockfile is committed, every build path installs frozen, and the mismatch test fails as it should.
- **Partial**: The app installs frozen, but a secondary path such as a lint job or CI tool resolves its own version, or the install could not be run.
- **Fail**: There is no committed lockfile, or a build that reaches production can resolve new versions.

## How to fix

1. Remove the lockfile from `.gitignore`, generate it once and commit it. Delete any lockfile from a second package manager.
2. Change the install command in CI and in the Dockerfile to the frozen form.

   ```dockerfile
   COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
   RUN pnpm install --frozen-lockfile
   ```

3. Fix the package manager's own version with the `packageManager` field in `package.json`.
4. Replace `npx tool@latest` with a dev dependency, so the lockfile covers it.

pnpm is our preference (DEP-006). Any package manager with a real lockfile passes this item.

## Exceptions

- A published library can also test against the newest allowed versions in a separate job. Its normal build should still use a lockfile.
- A project with no outside dependencies has nothing to lock. In Go, `go.sum` together with `go.mod` does this job.

## Ask the human

- "Which command does your hosting platform run to install dependencies?"

## References

- [pnpm install](https://pnpm.io/cli/install)
- [npm ci](https://docs.npmjs.com/cli/commands/npm-ci)
- [pip: secure installs](https://pip.pypa.io/en/stable/topics/secure-installs/)
