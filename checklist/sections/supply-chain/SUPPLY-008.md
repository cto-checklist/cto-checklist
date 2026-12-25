---
id: SUPPLY-008
title: Base images are fixed by digest and rebuilt regularly
question: "How old is the operating system inside the container you are running right now?"
summary: Every outside base image names an exact digest, a bot proposes newer ones, and production images are rebuilt at least monthly even when the app has not changed.
severity: recommended
stage: foundation
scope: project
applies_when: [containers]
automation: assisted
evidence: [repo, ci, runtime, cloud]
effort: s
group: Containers
related: [SUPPLY-001, SUPPLY-002, SUPPLY-009, DEP-001, DEP-002]
origin: added
---

## Why it matters

`FROM node:22-slim` is a moving name. Today's build and tomorrow's can start from different operating systems, and nothing in git shows it. If the publisher's account is taken over, your next build uses whatever they put there.

Fixing the image creates the opposite risk. An image that is never rebuilt keeps every security hole found since the day it was built. A stable service that nobody has deployed for a year is often the worst one. You need both halves: an exact version, and a routine that moves it forward.

## What good looks like

- Each outside `FROM` line has a readable tag and a `@sha256:` digest.
- The same goes for images used in CI jobs and copied into builds with `COPY --from`.
- Dependabot, Renovate or an equivalent opens a pull request when the tag points to a new digest.
- Production images are rebuilt and deployed at least once a month.
- Images come from an official or trusted publisher, and the base version still gets security updates.

## How to verify

1. List the image references.

   ```bash
   git ls-files | grep -iE '(^|/)([^/]*\.)?(dockerfile|containerfile)(\.[^/]*)?$' \
     | xargs grep -niE '^[[:space:]]*FROM |COPY --from='
   git ls-files | grep -iE '(compose[^/]*|workflows/.*)\.ya?ml$' | xargs grep -nE '^[[:space:]]*(-[[:space:]]*)?image:'
   ```

   Ignore names that refer to an earlier build stage, and `scratch`. Mark each of the others that has no `@sha256:`. Follow any `ARG` that sets the image name.

2. Compare a digest with what the tag points to today.

   ```bash
   docker buildx imagetools inspect node:22-slim
   ```

   The `Digest` line near the top is the one to compare. If yours differs, find out how long it has been behind.

3. Check the update bot. In Dependabot, look for the `docker` ecosystem. In Renovate, look for `docker:pinDigests` or `pinDigests`.

4. Check the age of the image that production runs. Get its exact reference from the platform, then read the build date.

   ```bash
   docker pull "$PROD_IMAGE"
   docker image inspect --format '{{.Created}}' "$PROD_IMAGE"
   ```

   Some build tools set a fixed date such as 1970 or 1980. In that case use the CI build date.

5. Look inside it, and check that the release is still supported by its publisher.

   ```bash
   docker run --rm --entrypoint cat "$PROD_IMAGE" /etc/os-release
   ```

   Images with no shell tools may not have `cat`. Read the base image's documentation instead.

6. Find what triggers a rebuild when nobody pushes code. Look for a scheduled workflow and check its last run.

## Evidence to capture

- Every outside image reference, with file, line and whether it has a digest.
- The build date of each production image.
- The operating system and version inside it.
- The update bot's configuration and the date of its last base image change.

## Verdict

- **Pass**: Every production base image has a digest, a bot moves it forward, and running images are less than 30 days old.
- **Partial**: Digests are fixed but updates are manual, or images use tags and are rebuilt monthly from a trusted publisher.
- **Fail**: Production uses `latest`, no tag or an unsupported base, or running images are more than 90 days old with no rebuild routine.

## How to fix

1. Add the digest next to the tag, using the output of step 2.

   ```dockerfile
   FROM node:22-slim@sha256:$DIGEST
   ```

   Write the real digest there. Use the one at the top of the output, which covers every CPU type.

2. Let the bot maintain it.

   ```yaml
   # .github/dependabot.yml
   updates:
     - package-ecosystem: docker
       directory: /
       schedule:
         interval: weekly
   ```

3. Add a monthly job that rebuilds with `docker build --pull --no-cache`, runs the tests and deploys through the normal path. The `--no-cache` part matters, because a cached `apt-get upgrade` layer never runs again.

With a digest in place, `--pull` alone does not bring a newer base. Merging the bot's pull request does.

## Exceptions

- If a buildpack or platform picks the base image, you cannot set a digest. Check that it applies updates and that you redeploy at least monthly.
- Images used only on a developer's machine can use a tag.

## Ask the human

- "Which service has gone longest without a deploy?"
- "Who merges the base image updates?"

## References

- [Docker: building best practices](https://docs.docker.com/build/building/best-practices/#pin-base-image-versions)
- [Dependabot: supported ecosystems](https://docs.github.com/en/code-security/dependabot/ecosystems-supported-by-dependabot/supported-ecosystems-and-repositories)
