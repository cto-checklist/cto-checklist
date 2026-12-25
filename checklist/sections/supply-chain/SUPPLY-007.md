---
id: SUPPLY-007
title: Releases are published without long-lived tokens
question: "Who holds a token that can publish a new version of your package to every customer?"
summary: Packages and images are published from CI with short-lived credentials tied to one repository and workflow. No permanent publish token sits in CI secrets or on a laptop.
severity: recommended
severity_note: Critical when outside users or customers install what you publish
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, ci, saas, human]
effort: s
group: Releases
related: [SUPPLY-002, SUPPLY-003, IAM-005, IAM-008, DEPLOY-001]
origin: added
---

## Why it matters

A publish token lets its holder ship code to everyone who installs your package. If it leaks from a CI log or a laptop, the attacker does not need your repository. They publish a new version directly, and your users install it as a normal update.

Trusted publishing removes the token. The registry checks a signed, short-lived identity from your CI system and accepts a release only from the repository and workflow you named. There is no permanent publish token left to steal.

This item applies only if the project publishes a package, image or other artifact that other systems install. If not, mark it not applicable.

## What good looks like

- CI publishes through OIDC, which npm and PyPI call trusted publishing.
- The registry entry names the exact repository and workflow, and a protected environment if you use one.
- Old publish tokens are revoked, and the registry refuses token publishing where it has that setting.
- Only a protected branch or tag can start a release.
- Registry accounts that can change the package have two-factor on, and at least two people hold that role.

## How to verify

1. Find out whether and how the project publishes.

   ```bash
   grep -nE '"(private|publishConfig)"' package.json
   grep -rnE "npm (stage )?publish|pnpm publish|changeset publish|semantic-release|twine upload|gh-action-pypi-publish|gem push|cargo publish|docker push|build-push-action|goreleaser" \
     .github .gitlab-ci.yml .circleci package.json Makefile scripts 2>/dev/null
   ```

2. Check which credential the publish job uses.

   ```bash
   grep -rnE "id-token:[[:space:]]*write|NPM_TOKEN|NODE_AUTH_TOKEN|PYPI|TWINE_|DOCKER(HUB)?_(TOKEN|PASSWORD)|registry-url|role-to-assume|workload_identity_provider" .github/workflows
   gh secret list --repo "$OWNER/$REPO"
   gh secret list --org "$ORG"
   ```

   Seeing `id-token: write` is not proof. A leftover `NPM_TOKEN` in the same job may be what it really uses.

3. Ask a package owner to open the registry settings. Record the trusted publisher's repository and workflow, whether token publishing is disabled, who the maintainers are, and which tokens still exist.

4. Check the last release. npm shows provenance for packages published this way from a public repository.

   ```bash
   npm view "$PACKAGE" dist.attestations --json
   npm view "$PACKAGE" maintainers --json
   ```

   No provenance does not prove that a token was used, because private repositories do not get it. Read the publish job's log as well.

5. Check who can start a release. Read the workflow trigger, the tag or branch rules and the environment's reviewers.

## Evidence to capture

- What is published, where, and the job that does it.
- The credential type for each registry.
- Publish tokens that still exist, by name and age only.
- Maintainers and their two-factor status, if visible.

## Verdict

- **Pass**: Every release uses short-lived credentials limited to the right repository and workflow, and no long-lived publish token remains.
- **Partial**: Trusted publishing works but an old token still exists, or the registry has no OIDC support and the token is narrow, expiring and limited to a protected release job.
- **Fail**: Releases depend on a long-lived token with broad rights, a personal token, or someone publishing from a laptop.

## How to fix

For npm, open the package settings, add your repository and workflow as a trusted publisher, then publish from that workflow.

```yaml
permissions:
  id-token: write # lets the job prove who it is
  contents: read
steps:
  - uses: actions/checkout@v6 # fix to a commit SHA, see SUPPLY-002
  - uses: actions/setup-node@v6
    with:
      node-version: "24"
      registry-url: "https://registry.npmjs.org"
      package-manager-cache: false
  - run: npm ci
  - run: npm publish
```

It needs npm 11.5.1 or later and a runner hosted by GitHub, GitLab.com or CircleCI. After one good release, choose the option that disallows tokens in the package's publishing access settings, then revoke the old tokens. npm plans to end direct publishing with access tokens in January 2027.

For PyPI, set up a trusted publisher in the project settings. For images, GitHub's registry accepts the job's own `GITHUB_TOKEN`, and the large cloud registries accept OIDC through a cloud role.

## Exceptions

- npm trusted publishing does not support self-hosted runners. Use a stage-only token, so that a maintainer with two-factor approves each version.
- A private registry that has no OIDC support can use a token limited to one package or repository, with an end date.

## Ask the human

- "Has anyone published from their laptop in the last year?"
- "Which publish tokens exist today, and who created them?"

## References

- [npm: trusted publishers](https://docs.npmjs.com/trusted-publishers)
- [npm: access tokens](https://docs.npmjs.com/about-access-tokens)
- [PyPI: trusted publishers](https://docs.pypi.org/trusted-publishers/)
