---
id: AUTH-005
title: All endpoints are documented
question: "Is /api-docs open to the public on your production app?"
summary: Every HTTP route, webhook and socket the app accepts is documented with its purpose and auth rule, and internal docs are not readable on the public internet.
severity: recommended
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime, http]
effort: m
group: Endpoints
related: [AUTH-006, AUTH-007, API-001, DOC-001]
origin: rodric
source: voice-note-02
---

## Why it matters

The endpoint that gets you breached is usually the one nobody remembers. A debug route from two years ago or an export added for one customer never shows up in a review, because no list mentions it.

The opposite mistake is common too. Many frameworks publish interactive docs by default. An internal API then hands every visitor a complete map, with a "try it" button.

## What good looks like

- A document or generated spec lists every route, webhook and socket message the app accepts.
- Each entry says what it does, who may call it, and what it takes and returns.
- The list is generated from code, or CI fails when code and list disagree.
- Docs for an internal API are off in production or need a login.
- Docs for a public API are public on purpose, and leave out internal routes.

## How to verify

1. Find the documentation.

   ```bash
   git ls-files | grep -Ei "openapi|swagger|asyncapi|\.graphql$|postman|bruno"
   git ls-files '*.md' '*.mdx' | xargs grep -lE "(GET|POST|PUT|PATCH|DELETE) /" 2>/dev/null
   git grep -nEi "swagger-ui|SwaggerModule|zod-openapi|FastAPI\(|drf.spectacular|swag init"
   ```

2. Build the real route list using AUTH-006.

3. Compare the two. With an OpenAPI JSON file, extract the documented side like this:

   ```bash
   jq -r '.paths | to_entries[] | .key as $p | .value | keys[]
     | select(IN("get","post","put","patch","delete")) | "\(ascii_upcase) \($p)"' "$OPENAPI_JSON" | sort > documented.txt
   ```

   Put the code's routes in `actual.txt` in the same format, then run `comm -3 documented.txt actual.txt`. Every line is a gap.

4. Pick three documented endpoints and call them locally. Check the response shape matches.

5. Check what production exposes, without credentials.

   ```bash
   for p in docs api-docs api/docs swagger swagger-ui swagger.json openapi.json redoc graphql graphiql; do
     curl -s -o /dev/null -w "/$p -> %{http_code}\n" "$BASE_URL/$p"
   done
   ```

   Open anything that returns 200. A single-page app often returns 200 for every path.

## Evidence to capture

- Where the documentation lives and how it is produced.
- Count of documented endpoints next to the count in code.
- The undocumented and the stale entries.
- The status of each docs URL in production, and whether that is intended.

## Verdict

- **Pass**: Every route in code is documented, the sample calls match, and production docs are private or public on purpose.
- **Partial**: Documentation exists and is mostly right, but a named set of endpoints is missing or stale.
- **Fail**: There is no endpoint documentation, a large share of routes is missing, or internal API docs are open to the public.

## How to fix

Generate the list from code so it cannot drift. Use the OpenAPI support for your framework, or start with the route list from AUTH-006 and add a purpose and an auth rule to each line.

Add a CI step that regenerates the file and fails when it differs from the committed one.

```bash
pnpm run openapi:generate && git diff --exit-code openapi.json
```

Turn off the interactive docs in production for internal APIs. In FastAPI, pass `docs_url=None, redoc_url=None, openapi_url=None`. In other frameworks, register the docs route only outside production.

## Exceptions

- Typed RPC between your own frontend and backend (tRPC, server actions) documents its shapes in types. You still need the list and the auth rule for each procedure.
- Routes a framework adds for itself, such as image resizing, can be covered by one line.

## Ask the human

- "These routes are in the code and not in the docs: `[list]`. Are they still used?"
- "API docs at `[URL]` are open to anyone. Is that intentional?"
