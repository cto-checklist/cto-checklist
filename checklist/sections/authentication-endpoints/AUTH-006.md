---
id: AUTH-006
title: Endpoints are easy to audit
question: "Can you list every route in this app in under 30 seconds?"
summary: One command, or one predictable place in the code, gives the complete list of routes, and nothing registers extra routes at runtime from config or a database.
severity: recommended
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime]
effort: m
group: Endpoints
related: [AUTH-005, AUTH-007, ADM-001]
origin: rodric
source: voice-note-02
---

## Why it matters

Every other endpoint check starts with a list. If the list is incomplete, the checks are too. You protect 40 routes, report success, and route 41 is the one that leaks.

Scattered or dynamic registration makes the list a guess. The person reviewing a pull request cannot tell that a new file quietly added a public path.

AUTH-005 asks whether endpoints are described. This item asks whether you can find them all.

## What good looks like

- One command prints every route with its method and handler.
- Without such a command, routes live in one place or follow a file convention.
- The output also shows the middleware or auth rule on each route.
- Routes are not created at runtime from a database or remote config.
- Webhooks, admin routes, health checks and library-mounted routes are in the list.

## How to verify

1. Try the framework's own command and time it.

   ```bash
   php artisan route:list            # Laravel
   bin/rails routes                  # Rails
   php bin/console debug:router      # Symfony
   mix phx.routes                    # Phoenix
   flask routes                      # Flask
   python manage.py show_urls        # Django, needs django-extensions
   ```

2. For file-based routing, list the files.

   ```bash
   git ls-files | grep -E "(^|/)app/.*/route\.(ts|js)$|(^|/)pages/api/|\+server\.(ts|js)$|(^|/)server/(api|routes)/"
   ```

   In Next.js, also list files with server actions. They accept requests from the internet too.

   ```bash
   git grep -lE "^[[:space:]]*['\"]use server['\"]"
   ```

3. For code-registered routes, count the files that define them.

   ```bash
   git grep -nE "\.(get|post|put|patch|delete|all|route)\([[:space:]]*['\"\`]/" -- '*.ts' '*.js'
   git grep -nE "@(Get|Post|Put|Patch|Delete|All)\(|@[a-z_]+\.(get|post|put|patch|delete|route)\(|HandleFunc\("
   ```

4. Look for dynamic registration: a route call inside a loop, or a path that comes from a variable. Read each one and decide whether the full list can still be known from the code.

5. Prove the list is complete. Start the app and print its live router, or read its startup log. Compare that with your list. Libraries often mount routes that no grep will find.

## Evidence to capture

- The command or convention, and how long it took.
- The complete route list with methods. AUTH-007 needs it.
- Number of files that register routes.
- Any dynamic registration, with file and line.
- Routes present in the live router and missing from the static list.

## Verdict

- **Pass**: One command or one convention gives the full list in under two minutes, and it matches the running app.
- **Partial**: You could build the full list by reading code, but it took longer or needed several sources, or you could not check it against the running app.
- **Fail**: You cannot produce a complete list, or routes are created at runtime from data.

## How to fix

If the framework has a route command, document it and stop there. If not, add a small script.

```ts
// scripts/routes.ts (Hono keeps its routes in app.routes)
import { app } from "../src/app";
for (const r of app.routes) console.log(r.method.padEnd(7), r.path);
```

If routes are scattered, move registration into one file that mounts each feature's router. The handlers can stay where they are. Replace routes created from data with one fixed route that takes a parameter and looks it up.

Commit the output as a snapshot and compare it in CI. A new endpoint then shows up in the pull request diff.

## Exceptions

- A plugin platform may need runtime routes. Accept it when all of them sit under one prefix with one auth rule, and the app can print them.
- A GraphQL API has one route. Audit the list of queries and mutations instead.

## Ask the human

- "Routes are spread over `[N]` files and I found no command to list them. Is there one?"
- "Does anything outside this repo add routes, such as an API gateway or edge functions?"
