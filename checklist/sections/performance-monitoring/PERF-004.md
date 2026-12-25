---
id: PERF-004
title: Heap dumps are possible and protected
question: "Could anyone trigger a heap dump from the internet right now?"
summary: The team can capture a heap dump from a running production process to find a leak, and any endpoint that produces one requires a secret token or sits behind Zero Trust.
severity: optional
severity_note: An unprotected heap dump endpoint is critical. It hands out everything in memory, including secrets and customer data.
stage: growth
scope: project
applies_when: []
automation: assisted
evidence: [repo, runtime, http, human]
effort: s
group: Memory
related: [PERF-002, PERF-003, SEC-001, SECRET-006]
origin: rodric
source: voice-note-11
---

## Why it matters

Once the graph says you have a leak, the next question is what is filling the memory. Reading code rarely answers it. A heap dump does. Some leaks appear only under real traffic, so you need to take the dump in production, for a short time.

A dump is also a copy of everything the process knows: database passwords, API keys, session tokens, customer records. Debug endpoints left open by a framework default are a well-known way to lose all of that in one request.

## What good looks like

- There is a known, written way to take a heap dump from one production instance.
- If it is an endpoint, it refuses requests without a secret token or header, or it is reachable only through Zero Trust or a private network.
- It is off by default and switched on when needed.
- Dumps are stored somewhere private and deleted after the investigation.
- The team knows that taking one freezes the process and can double its memory, so they take the instance out of traffic first.

## How to verify

1. Search for anything that can produce a dump or a profile.

   ```bash
   git grep -nIE "writeHeapSnapshot|getHeapSnapshot|heapdump|heapsnapshot-signal|node:inspector|--inspect|net/http/pprof|tracemalloc|memray|actuator|HeapDumpOnOutOfMemoryError" -- ':!*lock*'
   ```

   Watch for the ones that arrive by default. Importing `net/http/pprof` in Go adds `/debug/pprof/` to the default server. Spring Boot Actuator can expose `/actuator/heapdump`. Node's `--inspect` opens a debugger port.

2. For each endpoint, read the code or config that protects it. Follow the route through the middleware.

3. Run the app locally in production mode and call the paths without credentials. All of them should return 401, 403 or 404.

   ```bash
   for p in debug/pprof/ debug/pprof/heap actuator actuator/heapdump debug/heap heapdump; do
     curl -s -o /dev/null -m 20 -w "/$p -> %{http_code}\n" "http://localhost:$PORT/$p"
   done
   ```

4. Repeat on staging with permission. Do not probe production this way. If the endpoint is open, the request itself freezes the process and downloads a dump.

5. Ask someone to show how they would take a dump today. Do it on staging or locally and check that the file opens.

## Evidence to capture

- Each way to get a dump, and what protects it.
- Status codes without credentials.
- Where dumps are stored and who can read them. Never attach a dump to the audit.
- "Not implemented" if there is no way to take one.

## Verdict

- **Pass**: A working, protected way to take a dump exists, and every debug path refused an anonymous request.
- **Partial**: Nothing is exposed, but there is no known way to take a dump, or it works only by shell access and is not written down.
- **Fail**: A heap dump, profiler or debugger can be reached without credentials.

## How to fix

If anything is exposed, close it today. Then rotate the secrets that process held, because you cannot tell who has already downloaded them.

The safest method for Node needs no endpoint at all. Start the app with a signal handler:

```bash
node --heapsnapshot-signal=SIGUSR2 dist/server.js
kill -USR2 "$APP_PID"   # writes a .heapsnapshot file in the working directory
```

Open the file in the Memory tab of Chrome DevTools. Take two, an hour apart, and compare them.

For other runtimes: `jcmd $PID GC.heap_dump $FILE` for Java, `net/http/pprof` on a private port for Go, and `memray attach` for Python.

If your platform gives no shell access, add an endpoint that checks a token in constant time, and is registered only when an environment variable turns it on.

## Exceptions

- Not having this is acceptable for a small app with no memory problem. Mark the item waived, once you have confirmed that nothing is exposed.
- Serverless platforms usually offer no heap access. Reproduce the leak locally instead.

## Ask the human

- "If memory started climbing tonight, how would you find out what is using it?"
- "Where are old heap dumps kept, and who can open them?"
