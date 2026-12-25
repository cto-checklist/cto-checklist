# Writing checklist items

This is the guide for anyone, human or agent, who adds or edits an audit item.
Read `checklist/sections/health-endpoints/` first. It is the reference example.

## What an item is

One item is one thing a CTO wants to be true about a company's technology,
written so that a coding agent can check it and a human can fix it.

Every item answers five questions:

1. Why does this matter? (What goes wrong when it is missing.)
2. What does good look like? (Concrete, checkable.)
3. How do I verify it? (Steps an agent can run today.)
4. What is the verdict? (Pass, partial or fail, with no room to argue.)
5. How do I fix it? (The shortest path to a pass.)

## The ethos

These come from Rodric's original voice notes. Keep them.

- **Rigor over convenience.** Do not check that a file exists. Clone the repo and run it. Execute the tests. Stop the database and see what happens.
- **Evidence or it did not happen.** Every verdict rests on something captured: a command's output, a file and line, an API response.
- **Opinionated.** The checklist has preferences (pnpm, Cloudflare in front of everything, soft deletes, two health endpoints). State them plainly. When another tool does the same job, say "or an equivalent" in the pass criteria, and keep the preference in "How to fix".
- **Exceptions are fine when written down.** Real projects have good reasons to deviate. The item says which reasons are acceptable. The auditor asks. It does not fail blindly.
- **Stage-aware.** A two-person startup should not fail for lacking multi-region failover. Items say when they start to matter.

## Files

```
checklist/
  checklist.yaml                  manifest: domains, section order, traits
  sections/<slug>/
    section.yaml                  about the section
    <ID>.md                       one file per item
```

### section.yaml

```yaml
slug: health-endpoints            # must equal the folder name
title: Health Endpoints
prefix: HEALTH                    # every item id in this folder starts with it
summary: One sentence. What this section checks.
goal: >
  Two to four sentences describing the end state when everything here passes.
default_scope: project            # org | project | [org, project]
legacy_id: 07-health-endpoints    # the v1 folder name, when there was one
before_you_start:                 # optional: what the auditor needs in hand
  - Know how to start the app locally.
origin: rodric                    # rodric | expanded | proposed
```

### Item frontmatter

```yaml
id: HEALTH-001                    # PREFIX-NNN. Never renumber a published id.
title: Basic health endpoint exists          # states the desired end state, max 90 chars
question: "How does your load balancer know the app is actually alive?"
summary: One or two sentences saying exactly what must be true. Max 320 chars.
severity: critical                # critical | recommended | optional
severity_note: Critical once serious money is involved   # optional
stage: foundation                 # foundation | growth | scale
scope: project                    # org | project | [org, project]
applies_when: [http-api]          # traits from checklist.yaml. [] means always.
automation: auto                  # auto | assisted | manual
evidence: [repo, runtime, http]   # where the proof comes from
effort: s                         # s | m | l  (to fix, not to audit)
group: Basic health               # optional sub-heading inside the section
related: [HEALTH-002, RES-001]
origin: rodric                    # rodric | expanded | proposed
source: voice-note-03             # which transcript, when origin is rodric
status: stable                    # stable | proposed  (omit for stable)
legacy_ids: []                    # old ids this item replaces
```

How to choose the values:

| Field | Rule |
|---|---|
| `question` | The line that makes a CTO wince. Specific, a little uncomfortable, answerable. Keep the v1 question when it is good. |
| `severity` | **critical**: failing can cause an outage, breach, data loss or lost revenue. **recommended**: failing raises risk or slows the team. **optional**: nice once the basics are solid. Keep the v1 severity unless it is clearly wrong; if you change it, say so in your report. |
| `stage` | **foundation**: any app with real users. **growth**: paying customers and a team beyond a couple of engineers. **scale**: serious money or traffic. When v1 said "critical when serious money involved", use `stage: scale` and put the nuance in `severity_note`. Most items are foundation. |
| `scope` | `org` for things checked once per company (policies, accounts). `project` for things checked per codebase. Both when the org sets a rule and each project must follow it. |
| `applies_when` | Only traits listed in `checklist.yaml`. Use the smallest set that makes the item meaningless without it. `[]` is the right answer for most repo and process items. |
| `automation` | **auto**: an agent with the repo and standard CLIs can reach a verdict alone. **assisted**: an agent gathers most of the evidence and needs access or a human answer for the rest. **manual**: only a human can answer (policy, process, intent). |
| `evidence` | `repo` files, `ci` config and run history, `github` forge settings/API, `runtime` running the app or tools, `http` probing a deployed URL, `dns` lookups, `cloud` provider console/API, `saas` a third-party dashboard, `human` asking someone. |
| `effort` | To fix from a typical failing state. **s**: under a day. **m**: a few days. **l**: a project. |
| `origin` | **rodric**: the substance is in one of the 21 voice-note transcripts. Set `source: voice-note-NN`. **expanded**: it was in the v1 checklist and has no transcript behind it. **added**: new in v2 and accepted. **proposed**: new and not yet accepted. Must also set `status: proposed`. |

### Item body

These headings, in this order. The first five required ones must all be present.

```markdown
## Why it matters            (required) 2 short paragraphs at most. The failure story.
## What good looks like      (required) Bullets. Each one checkable.
## How to verify             (required) Numbered steps. Commands in fenced blocks.
## Evidence to capture       (optional) Bullets. What goes in the audit result.
## Verdict                   (required) Three bullets: **Pass**, **Partial**, **Fail**.
## How to fix                (required) Shortest path. A code or config sketch when it helps.
## Exceptions                (optional) Valid reasons to waive or mark not applicable.
## Ask the human             (optional) Exact questions to ask when automation runs out.
## References                (optional) Links to primary sources only.
```

Do not add other `##` headings. Use `###` inside a section if you must.

## Writing rules

Plain English. The reader is a busy CTO or a coding agent, and neither wants prose.

- One idea per sentence. Short sentences.
- Say the concrete thing. "The app keeps serving traffic to a dead instance", not "availability may be impacted".
- No em dashes. No semicolons where a full stop works. No "it's not X, it's Y" constructions.
- No filler openers ("In today's world", "It is important to note").
- No invented abstractions or coined labels. Use the words an engineer would say out loud.
- Write to "you" and "the app". Never blame a person or a team.
- Do not mention any real company, client or product being audited.
- British or American spelling is fine. Be consistent inside a file.

## Verification rules

- **Run things.** Prefer a step that executes over one that greps. Where both are possible, grep first to find the thing, then run it to prove it.
- **Commands must be real.** Only use commands and flags you are sure exist. If you are not sure of a flag, describe the step in words instead. A wrong command is worse than no command.
- **Stack-neutral first.** Start with checks that work for any stack, then add framework-specific hints. Cover at least JavaScript/TypeScript, and mention Python, Go, Ruby or PHP patterns when the check is a grep.
- **Placeholders** are `$UPPER_CASE` shell variables (`$PORT`, `$OWNER`, `$REPO`, `$BASE_URL`), not `<angle brackets>`.
- **Read-only by default.** A step that changes anything (stopping a service, sending an email) must be local or clearly marked as needing permission. Never tell the auditor to change production.
- **No secrets in evidence.** Record that a token exists and where it is read from. Never its value.
- **GitHub checks** use `gh api`. Note the permission needed when it is more than read access.
- **Partial is a real verdict.** Define it. It means "the main thing is there and a named piece is missing", or "it looks right and could not be proven by running it".

## Migrating a v1 section

The v1 material is in the version 1 repository:

- `checklist/<NN-slug>/items.yaml` and `guide.md`: the old items and the long verification guide.
- `transcripts/*.txt`: Rodric's 21 voice notes. The source of truth for intent.
- `NOTES.md`: the raw item list drawn from the voice notes.

For each item:

1. Keep the id. Keep the title and question unless they are weak.
2. Read the transcript passage behind it. Make sure the item still says what Rodric meant. If v1 drifted, go back to his intent.
3. Carry over every useful command and criterion from the old guide. Drop the ones that are wrong, redundant or cannot run.
4. Write "Why it matters" and "How to fix". v1 mostly lacked them.
5. Do not merge or delete v1 items. If two overlap badly, keep both, make the boundary clear in each, and mention it in your report.
6. If the section has an obvious gap, add an item with the next free number, `origin: proposed` and `status: proposed`. A few strong additions beat many weak ones.

`docs/v1-item-index.txt` lists every v1 id and title, for `related` links. Note
that v1 used `SEC-` for two sections. In v2 the secrets management items are
`SECRET-001` to `SECRET-006` with `legacy_ids: [SEC-00N]`. Infrastructure
security keeps `SEC-`.

## Check your work

```bash
./cto lint --only <section-slug>
```

It must report 0 errors for each section you wrote. References to items in
sections that other people are still writing are hidden by `--only`.
