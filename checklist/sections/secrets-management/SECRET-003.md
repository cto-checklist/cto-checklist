---
id: SECRET-003
title: Secrets are not stored on the file system
question: "Are there any .env files sitting on a production server right now?"
summary: No production server, container image or build artifact holds a secret in a file, and no deploy step writes one to disk.
severity: critical
stage: foundation
scope: project
applies_when: []
automation: assisted
evidence: [repo, ci, runtime, cloud]
effort: m
group: Secret storage
related: [SECRET-001, SECRET-002, SECRET-004, HA-003]
origin: rodric
source: voice-note-21
legacy_ids: [SEC-003]
---

## Why it matters

Files get copied. A `.env` on a server ends up in the nightly backup, the disk snapshot, and the archive someone made before an upgrade. One bug that lets an attacker read a file, or a web server pointed at the wrong folder, and every key you have is a download.

Images are worse. A secret copied into a Docker layer stays there after a later step deletes it. Everyone who can pull the image can read it.

## What good looks like

- Production hosts and running containers hold no `.env`, key or credential files.
- Images and build artifacts contain no secrets in any layer.
- CI does not write secrets to files that get cached or uploaded.
- TLS certificates are handled by Cloudflare, the platform or cert-manager. Private keys are not deployed with the app.
- Cloud access uses the machine's own identity, not a downloaded key file.

## How to verify

1. Look for deploy steps and docs that write or copy secret files.

   ```bash
   git grep -nEi "(COPY|ADD) .*(\.env|\.pem|\.key|credentials)|COPY \. " -- '*Dockerfile*'
   git grep -nEi ">+ *['\"]?[^ ]*(\.env|\.pem|\.key|credentials)|scp .*\.env|EnvironmentFile" -- '.github/*' '*.sh' '*.md' '*.yml' '*.yaml' '*.service'
   cat .dockerignore
   ```

   `COPY . .` with no `.env` line in `.dockerignore` copies whatever is on the build machine.

2. Build the image and look inside it.

   ```bash
   docker build -t audit-image .
   docker run --rm --entrypoint sh audit-image -c \
     'find / -xdev \( -name ".env*" -o -name "*.pem" -o -name "*.key" -o -name "*credentials*" \) 2>/dev/null | grep -vE "node_modules|/etc/ssl|/usr/(share|lib)"'
   docker history --no-trunc --format '{{.CreatedBy}}' audit-image | grep -iE "secret|token|password|_key"
   ```

   An image with no shell needs `docker save` and a look through the layers instead. Build arguments show up in the history, so a secret passed with `--build-arg` is exposed.

3. Check the live host or container. Ask someone with access to run this. It prints paths only.

   ```bash
   find / -xdev \( -name ".env*" -o -name "*.pem" -o -name "*service-account*.json" \) -not -path "*/node_modules/*" 2>/dev/null
   ```

   Sort real secrets from public certificates by location, without opening them into the report.

4. Confirm the web server does not serve them.

   ```bash
   for p in .env .env.production .git/config config.json; do
     curl -s -o /dev/null -w "/$p -> %{http_code} %{content_type}\n" "$BASE_URL/$p"
   done
   ```

   A single-page app may return 200 with HTML for any path. If the type is not HTML, stop and tell the owner at once.

5. Look for long-lived cloud key files, such as `GOOGLE_APPLICATION_CREDENTIALS` pointing at a JSON file.

## Evidence to capture

- Paths of any secret files on hosts or in images. Never the contents.
- Deploy steps that write secrets to disk.
- How TLS keys and cloud credentials are handled.
- The result of the web probe.

## Verdict

- **Pass**: No secret files exist on the host or in the image, and nothing in the deploy writes one.
- **Partial**: The repo and image are clean, but you could not check the live host, or secrets are written to a memory-backed mount for a stated reason.
- **Fail**: A `.env`, key or credential file is on a production host, in an image layer, or reachable over the web.

## How to fix

1. Inject the values through the environment (see SECRET-002) and confirm the app starts without the file.
2. Delete the file from the host. Remember old releases, home folders and backups.
3. Replace every secret that was in it. The copies in backups stop mattering once the values are dead.
4. Add `.env*`, `*.pem` and `*.key` to `.dockerignore`.

If a build needs a secret, such as a private package token, use a build secret. It never lands in a layer.

```dockerfile
# syntax=docker/dockerfile:1
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc pnpm install --frozen-lockfile
```

Swap cloud key files for the platform's identity: a service account attached to the workload, or an IAM role.

## Exceptions

- Kubernetes and Docker secrets mounted in memory (tmpfs) are acceptable. Record that the mount is memory-backed.
- Software that can only read a file, such as some databases, may have one that a single user can read. Write down which and why.

## Ask the human

- "How do secrets get to the production server, step by step?"
- "I cannot open a shell in production. Can you run this search and share the paths?"
