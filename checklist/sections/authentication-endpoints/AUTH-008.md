---
id: AUTH-008
title: Requests fail fast, with no heavy work before auth
question: "Could a bad actor hammer your database before auth even runs?"
summary: A request without valid credentials is refused before the app runs business queries, accepts uploads, calls outside services or parses large bodies.
severity: critical
stage: foundation
scope: project
applies_when: [http-api]
automation: auto
evidence: [repo, runtime]
effort: s
group: Endpoints
related: [AUTH-007, AUTH-009, RATE-001, API-003]
origin: rodric
source: voice-note-02
---

## Why it matters

A stranger should cost you almost nothing. If the app loads a report, stores a 200 MB upload or calls a paid API before it asks who is calling, one laptop with a loop can take you down or run up your bill. No account is needed.

It also leaks information. A route that validates or looks things up first tells an anonymous caller which records exist.

This item is about order: what runs before the check. AUTH-009 is about the cost of the check itself.

## What good looks like

- Auth runs before the handler, body validation and any upload parser.
- An anonymous request causes no business queries and no outside calls.
- Nothing is written to disk or object storage before auth passes.
- A body size limit applies to every request, including unauthenticated ones.
- Global middleware that runs before auth does only cheap work, such as a request id or CORS.

## How to verify

1. Write down the middleware order from the app's entry file. Mark where auth sits.

   ```bash
   git grep -nE "app\.use\(|\.register\(|MIDDLEWARE|->middleware|before_action|r\.Use\("
   ```

2. Find the expensive work and check that it sits after auth.

   ```bash
   git grep -nEi "multer|formidable|busboy|formData\(\)|UploadFile|bodyLimit|express\.json"
   ```

   In route definitions, `upload.single("file"), requireAuth` is the wrong way round.

3. Prove it. Stop the local database, then call protected routes with no credentials.

   ```bash
   docker compose stop db
   curl -s -m 10 -w "\nHTTP %{http_code} in %{time_total}s\n" "http://localhost:$PORT/$PROTECTED_PATH"
   docker compose start db
   ```

   A fast 401 means nothing touched the database. A 500 or a hang means something did.

4. Send a large upload with no credentials to an upload route on the local app.

   ```bash
   dd if=/dev/zero of=/tmp/big.bin bs=1048576 count=100
   curl -s -o /dev/null -w "HTTP %{http_code}, sent %{size_upload} bytes in %{time_total}s\n" \
     -F "file=@/tmp/big.bin" "http://localhost:$PORT/$UPLOAD_PATH"
   rm /tmp/big.bin
   ```

   You want a 401 or 413. Check that no file appeared in the upload folder or bucket.

5. Send an invalid body with no credentials. A 401 is right. A 400 or 422 with field errors means validation ran first.

## Evidence to capture

- The middleware order, with auth marked.
- Status and time with the database stopped.
- Status, bytes sent and leftover files from the upload test.
- Any handler that does work before its auth check, with file and line.

## Verdict

- **Pass**: Anonymous requests get a fast refusal with the database stopped, uploads are refused before storage, and no route you checked does work before auth.
- **Partial**: The order is right in the code but you could not run the tests, or the only early work is small and named, such as parsing a size-limited JSON body.
- **Fail**: Any protected route queries business data, stores a file, or calls an outside service before it checks credentials.

## How to fix

Move auth to the top. In most apps this is a change of a line or two.

```ts
app.use(requestId());
app.use(requireAuth);                                   // before parsers and handlers
app.use(express.json({ limit: "100kb" }));
app.post("/files", upload.single("file"), saveFile);    // parser runs after auth
```

For large files, have the browser upload straight to object storage with a short-lived signed URL. Your app hands out the URL only after auth.

Set a body size limit at the proxy as well, so oversized requests never reach the app.

## Exceptions

- Webhook receivers must read the raw body before they can check the signature. That is fine with a size limit (see AUTH-010).
- Login and signup do real work for anonymous callers. Protect them with rate limits (see RATE-001).
- Looking up the session is part of the auth check. It is not heavy work.

## Ask the human

- "`[route]` does `[work]` before it checks the caller. Is there a reason?"
