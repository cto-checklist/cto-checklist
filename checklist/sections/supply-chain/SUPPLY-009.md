---
id: SUPPLY-009
title: You can list every component in what you ship
question: "The next Log4Shell is announced tonight. How long until you know if you ship it?"
summary: The team can produce a software bill of materials for any production release in minutes, and use it to answer whether a named package and version is inside.
severity: optional
severity_note: Recommended or required when customers or regulators ask for an SBOM
stage: growth
scope: project
applies_when: []
automation: auto
evidence: [repo, ci, runtime]
effort: s
group: Releases
related: [SUPPLY-001, SUPPLY-008, DEP-001, IR-005]
origin: added
---

## Why it matters

A serious hole is announced in a library you have never heard of. It may be five levels down in your dependencies, or in the operating system of a container. The question from customers is simple: are you affected?

Teams without a list search one repository after another by hand and still cannot be sure. A software bill of materials, or SBOM, is that list in a standard format. Larger customers also ask for one before they sign.

DEP-001 checks for known holes today. This item checks that you can answer a new question about what is running, including older releases.

## What good looks like

- One command or CI step produces an SBOM in SPDX or CycloneDX format.
- It covers indirect dependencies. For a container it also covers operating system packages.
- One is saved for each production release and can be matched to the version that is running.
- Someone has used it to look up a package across all projects.

## How to verify

1. Check whether one is already produced.

   ```bash
   grep -rniE "sbom|syft|cyclonedx|spdx" \
     .github .gitlab-ci.yml .circleci Dockerfile* Makefile package.json 2>/dev/null
   ```

2. Produce one now. Use the line that fits the project.

   ```bash
   # A container image, including system packages
   syft "$IMAGE" -o spdx-json=./sbom.spdx.json
   # An npm project, from the lockfile
   npm sbom --package-lock-only --sbom-format spdx > sbom.spdx.json
   # A pnpm project, with pnpm 11
   pnpm sbom --sbom-format spdx --out sbom.spdx.json
   ```

   GitHub can also build one from its dependency graph. The first call starts the job and returns a link. The second downloads the file. Try it again after a few seconds if it is empty.

   ```bash
   SBOM_URL=$(gh api "repos/$OWNER/$REPO/dependency-graph/sbom/generate-report" --jq .sbom_url)
   gh api "$SBOM_URL" > sbom.spdx.json
   ```

3. Check that it is complete. Count the packages, then look for one indirect dependency you know is there.

   ```bash
   jq '.packages | length' sbom.spdx.json
   jq -r --arg name "$PACKAGE" '.packages[] | select(.name | contains($name)) | "\(.name) \(.versionInfo)"' sbom.spdx.json
   ```

   A list with only the direct dependencies is not enough. For a container, look for a system package such as `openssl` too.

4. Run the drill. Pick a package and ask which production services contain it and in which version. Time the answer.

5. Take the version running in production and find its saved SBOM.

## Evidence to capture

- The command or CI step, and the format.
- The number of packages, and the result of the lookup for a known indirect dependency.
- How long the drill took across all production services.
- Where SBOMs are saved and which releases have one.

## Verdict

- **Pass**: A complete SBOM can be produced or fetched for the release that is running, and the drill gave an answer in under 30 minutes.
- **Partial**: One can be produced for the current code but is not saved per release, or it leaves out system packages in a container.
- **Fail**: No usable list can be produced, or it leaves out indirect dependencies.

## How to fix

Add one step to the release workflow and keep the file with the release.

```bash
syft "$IMAGE" -o spdx-json=./sbom.spdx.json
gh release upload "$TAG" sbom.spdx.json
```

Syft reads images and folders in many languages, so it is a good single choice for a mixed stack. Trivy or an equivalent also works.

Then write the drill down as a short runbook: where the files are, the command that searches them, and who answers customers.

## Exceptions

- One small service with a committed lockfile and no container can use the lockfile as its list. Searching it answers the same question.
- A customer may ask for a certain format or level of detail. Follow the contract.

## Ask the human

- "Has a customer or regulator asked you for an SBOM?"
- "When the last big vulnerability came out, how did you check whether you were affected?"

## References

- [Syft](https://github.com/anchore/syft)
- [GitHub: SBOM REST API](https://docs.github.com/en/rest/dependency-graph/sboms)
- [CISA: software bill of materials](https://www.cisa.gov/sbom)
