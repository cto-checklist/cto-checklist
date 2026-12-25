---
id: CACHE-002
title: Changed assets get a new name through content hashes
question: "Do users need to hard-refresh to get your latest deploy?"
summary: JS and CSS filenames contain a hash of their content, HTML always points to the current names, and old files stay available for a while after a deploy.
severity: recommended
stage: foundation
scope: project
applies_when: [web-frontend]
automation: auto
evidence: [repo, runtime, http]
effort: s
group: Static assets
related: [CACHE-001, SEC-003, SEC-006, DEPLOY-001]
origin: rodric
source: voice-note-12
---

## Why it matters

With a fixed name like `main.js`, you have two bad choices. Cache it for long, and users run last week's code against this week's API. Cache it briefly, and everyone downloads it again on every visit.

A hash in the name removes the choice. A changed file is a new URL, so the browser fetches it. An unchanged file keeps its URL and stays cached for a year. "Try a hard refresh" is a sentence support should never have to say.

## What good looks like

- JS and CSS names include a content hash, such as `main.a1b2c3d4.js`.
- Images and fonts imported by the code are hashed too.
- The hash changes only when the content changes, not on every build.
- HTML is sent with `no-cache` or a very short lifetime, so it always names the current files.
- Files from the previous release keep working for people with an open tab.

## How to verify

1. Build twice from the same commit and compare the names.

   ```bash
   pnpm build && find dist build .next/static public/build -type f 2>/dev/null \
     | grep -E "\.(js|css)$" | sort > /tmp/build1.txt
   pnpm build && find dist build .next/static public/build -type f 2>/dev/null \
     | grep -E "\.(js|css)$" | sort > /tmp/build2.txt
   diff /tmp/build1.txt /tmp/build2.txt && echo "same names"
   head /tmp/build1.txt
   ```

   Next.js puts a build id in one folder name, so a small difference there is normal.

2. Change one visible word in one component, build again and compare. Only the files that contain it, and the ones that import them, should get new names. Undo the change.

3. Check what the live page uses.

   ```bash
   curl -sL --compressed "$BASE_URL/" | grep -oE '(src|href)="[^"]+\.(js|css)[^"]*"' | head
   ```

   Names like `main.js?v=123` rely on a query string. Some caches ignore it, and people forget to raise the number.

4. Check the HTML's own header. A long lifetime here defeats the hashes.

   ```bash
   curl -s -o /dev/null -D - "$BASE_URL/" | grep -iE "^(cache-control|cf-cache-status):"
   ```

5. Take an asset URL from the previous release and request it. It should still return 200. If it returns 404, an open tab breaks when it loads the next page.

## Evidence to capture

- Sample filenames from the build and from the live page.
- Whether two builds gave the same names.
- The `Cache-Control` header on the HTML and on a hashed file.
- Whether the previous release's files still load.

## Verdict

- **Pass**: JS and CSS are content-hashed, unchanged files keep their names, and HTML is always revalidated.
- **Partial**: Hashes work, but every build renames everything, HTML is cached for more than a few minutes, or old files vanish at deploy.
- **Fail**: JS or CSS has a fixed name, or relies on a query string that someone changes by hand.

## How to fix

Vite and Next.js hash filenames by default, so remove whatever turned it off. In webpack:

```js
output: { filename: "[name].[contenthash].js", clean: true },
```

Rails, Laravel and Django have the same feature: Propshaft or Sprockets digests, Vite with `@vite`, and `ManifestStaticFilesStorage`.

Then send `Cache-Control: no-cache` on HTML. That lets browsers keep a copy but makes them check it first. Upload new assets before you switch the HTML, and delete old ones a week later, not during the deploy. If a lazy-loaded file still fails, catch the error and reload the page once.

## Exceptions

- Files that must keep a fixed name, such as `robots.txt`, `sw.js` or an embed script customers paste into their sites. Give them a short lifetime.

## Ask the human

- "After a deploy, do users ever report a blank page or old behaviour until they refresh?"
