---
id: CACHE-001
title: Static assets are cached at the edge
question: "Are users downloading your JS bundle from your origin server?"
summary: JavaScript, CSS, images and fonts are served from Cloudflare or an equivalent CDN with a long Cache-Control lifetime, and repeat requests are cache hits.
severity: recommended
stage: foundation
scope: project
applies_when: [web-frontend]
automation: auto
evidence: [http, repo, saas]
effort: s
group: Static assets
related: [CACHE-002, SEC-003, FEP-002]
origin: rodric
source: voice-note-12
---

## Why it matters

Without an edge cache, every visitor downloads the same files from one server in one city. A user on another continent waits on every round trip. A traffic spike makes your app server spend its time sending the logo instead of answering requests.

Being behind a CDN is not enough. If the app sends `Cache-Control: no-cache` or `max-age=0` on its bundle, the CDN obeys and passes requests back to you. You pay for a cache that caches nothing.

## What good looks like

- All JS, CSS, image and font files come through the CDN.
- Files with a content hash send `Cache-Control: public, max-age=31536000, immutable`.
- Files with a fixed name (favicon, logo) have a shorter lifetime that someone chose.
- The second request for a file is a cache hit.
- Text files are compressed with Brotli or gzip.

## How to verify

1. Collect the asset URLs from the key pages.

   ```bash
   curl -sL --compressed "$BASE_URL/" \
     | grep -oE '(src|href)="[^"]+\.(js|css|png|jpe?g|webp|avif|svg|woff2)[^"]*"' \
     | cut -d'"' -f2 | sort -u | head -20
   ```

   Make relative paths absolute by adding `$BASE_URL` in front.

2. Request one of each type twice and read the headers.

   ```bash
   for i in 1 2; do
     curl -s -o /dev/null -D - -H "Accept-Encoding: br, gzip" "$ASSET_URL" \
       | grep -iE "^(cache-control|cf-cache-status|x-cache|x-vercel-cache|age|content-encoding|set-cookie):"
     echo "--"
   done
   ```

   | CDN | Header | Hit looks like |
   |---|---|---|
   | Cloudflare | `cf-cache-status` | `HIT` |
   | CloudFront | `x-cache` | `Hit from cloudfront` |
   | Fastly | `x-cache` | `HIT` |
   | Vercel | `x-vercel-cache` | `HIT` |

   `DYNAMIC` on Cloudflare means it never tried to cache the file. `MISS` twice can mean two different edge machines, so try a few more times.

3. Look for a `Set-Cookie` header on static files. It often stops a CDN from caching them.

4. Check files that live elsewhere. Images served straight from a storage bucket's own URL skip the CDN.

5. With dashboard access, read the cache hit ratio for static files over the last week.

## Evidence to capture

- The CDN in use.
- Headers from the second request for a JS, CSS, image and font file.
- The hit ratio, if available.
- Any asset host that is not behind the CDN.

## Verdict

- **Pass**: Every sampled asset type is a cache hit at the edge on repeat requests and has a deliberate lifetime, a year for hashed files.
- **Partial**: JS and CSS are cached but images or fonts are not, or lifetimes are under a day on hashed files.
- **Fail**: There is no CDN in front of static files, or JS and CSS send no cache header, `no-store` or `max-age=0`.

## How to fix

Put the site behind Cloudflare (SEC-001), then send the right header from the app or web server.

```nginx
location /assets/ {
  add_header Cache-Control "public, max-age=31536000, immutable";
}
```

Only use a one-year lifetime on files with a hash in the name (CACHE-002). For the rest, start with `max-age=3600`. Point a hostname behind the CDN at your storage bucket, and use that hostname in image URLs.

Vercel, Netlify and Cloudflare Pages set this up for build output. Check files in the `public` folder yourself, because they usually get a short lifetime.

## Exceptions

- An internal tool with a few users in one place gains little. Browser caching is enough.
- Private files, such as customer uploads, must not be in a public cache. See CACHE-003.

## Ask the human

- "Which CDN is in front of the site, and are uploads and images behind it too?"
