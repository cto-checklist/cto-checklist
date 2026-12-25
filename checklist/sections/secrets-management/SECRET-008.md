---
id: SECRET-008
title: No secret reaches the browser
question: "If I open your site and search its JavaScript for keys, what will I find?"
summary: The code, source maps and API responses sent to browsers contain only values that are safe to publish, and any public key is locked to your domain or to low-risk actions.
severity: critical
stage: foundation
scope: project
applies_when: [web-frontend]
automation: auto
evidence: [repo, runtime, http]
effort: s
group: Secret security
related: [SECRET-002, SECRET-004, CSS-002, ERR-004]
origin: added
---

## Why it matters

A developer needs an API key in a page and gets `undefined`. They add `NEXT_PUBLIC_` to the name and it works. The key is now in a file that every visitor downloads. The secret manager, the clean git history and the access rules did nothing to stop it.

Attackers fetch JavaScript bundles and search them all day. A model provider key found this way turns into a large bill by morning.

## What good looks like

- Built browser files contain no secret keys.
- Variables with a public prefix (`NEXT_PUBLIC_`, `VITE_`, `PUBLIC_`, `REACT_APP_`, `EXPO_PUBLIC_`) hold only values you would print on a poster.
- Calls that need a secret go through your server.
- Public keys, such as maps or analytics, are restricted by domain and by API.
- Source maps are uploaded to the error tracker and not served to everyone.
- Server-rendered page data does not carry whole config objects.

## How to verify

1. List every public variable by name and judge each one.

   ```bash
   git grep -hoE "(NEXT_PUBLIC|NUXT_PUBLIC|VITE|PUBLIC|REACT_APP|EXPO_PUBLIC|GATSBY)_[A-Z0-9_]+" | sort -u
   ```

   Names with `SECRET`, `PRIVATE`, `TOKEN`, `SERVICE_ROLE` or `ADMIN` need an immediate look.

2. Find build settings that inject values into the bundle.

   ```bash
   git grep -nE "DefinePlugin|define:[[:space:]]*\{|publicRuntimeConfig|env:[[:space:]]*\{" -- '*config*'
   ```

3. Build for production and scan the output. Use the folder your framework serves to browsers.

   ```bash
   pnpm build
   gitleaks dir --redact --verbose "$CLIENT_BUILD_DIR"      # .next/static, dist, build/client
   ```

4. Scan what is really live. This only downloads public files.

   ```bash
   mkdir -p /tmp/live-js && curl -s "$BASE_URL" -o /tmp/live-js/index.html
   grep -oE '(src|href)="[^"]+\.js[^"]*"' /tmp/live-js/index.html | sed -E 's/^(src|href)="//; s/"$//' | sort -u \
     | while read -r u; do
         case "$u" in http*) full="$u" ;; /*) full="$BASE_URL$u" ;; *) full="$BASE_URL/$u" ;; esac
         curl -s "$full" -o "/tmp/live-js/$(echo "$u" | shasum | cut -c1-12).js"
       done
   gitleaks dir --redact --verbose /tmp/live-js
   ```

   Repeat for the signed-in area. It often loads different files.

5. Check for public source maps. Take one script URL, add `.map`, and request it.

6. View the source of a signed-in page and read the embedded data (`__NEXT_DATA__` or similar). Look for config, tokens and other users' fields.

7. For each public key that is there on purpose, ask someone to show its restrictions in the provider's console.

## Evidence to capture

- Public variable names, each marked safe, unsafe or unknown.
- Scan results for the build and the live site, redacted.
- Whether source maps are public.
- Restrictions on each intended public key.

## Verdict

- **Pass**: No secret is in the build, the live files or the page data, and every public key is restricted.
- **Partial**: No secret is exposed, but a public key has no restrictions, or source maps are open to everyone.
- **Fail**: Any secret key, private token or privileged credential can be read from the browser.

## How to fix

If you find one, revoke it now. It has been public since the day it shipped. Then check the provider's usage log for calls that were not yours.

Move the call to your server.

```ts
// Server route. The browser calls this, and the key stays here.
app.post("/api/summarise", requireAuth, async (c) => {
  const { text } = await c.req.json();
  return c.json(await model.summarise(text, { apiKey: config.MODEL_API_KEY }));
});
```

Add a login check and a rate limit, or people will use your route in place of the key (see RATE-001).

In Next.js, add `import "server-only"` to modules that read secrets. The build then fails if a browser component imports one. Last, run the step 3 scan in CI after each build.

## Exceptions

- Publishable keys are made for browsers: Stripe `pk_`, analytics ids, an error tracker DSN, and Supabase or Firebase client keys. For the last two, check that row-level security or security rules are on, because those rules are the real protection.
- The same rules apply to mobile and desktop apps. Anything in the package can be read.

## Ask the human

- "`[NAME]` is sent to every visitor. Is it meant to be public?"
- "Is this maps or analytics key restricted to your domain?"
