/**
 * A made-up audit of a made-up company, so the site can show a real report.
 * Every status is chosen by a fixed rule, so the report is the same on each build.
 * Four results are written by hand to show what real evidence looks like.
 */
import {
  computeScore,
  parseResult,
  parseWaiver,
  planAudit,
  renderReportHtml,
  renderResult,
  type AuditResult,
  type Item,
  type ResultStatus,
  type Scorecard,
  type Waiver,
} from "@cto-checklist/core";
import { catalog } from "./catalog";

export const SAMPLE = {
  org: "Acme",
  target: "storefront-api",
  targetName: "Storefront API",
  date: "2026-12-01",
  stage: "growth" as const,
  traits: [
    "web-frontend", "http-api", "database", "cache-store", "background-jobs", "user-accounts",
    "admin-panel", "payments", "email-sending", "personal-data", "eu-users", "coding-agents",
    "containers", "third-party-apis",
  ],
};

const CRITICAL_FAILS = new Set(["HA-003", "RATE-004"]);
const WAIVED = new Set(["ERR-006"]);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100;
}

function statusFor(item: Item): ResultStatus {
  if (CRITICAL_FAILS.has(item.id)) return "fail";
  const n = hash(item.id);
  if (item.severity === "critical") {
    if (n < 74) return "pass";
    if (n < 93) return "partial";
    return "blocked";
  }
  if (n < 52) return "pass";
  if (n < 71) return "partial";
  if (n < 91) return "fail";
  if (n < 97) return "blocked";
  return "not_applicable";
}

/** Pulls "- **Pass**: text" out of an item's Verdict section. */
function verdictLine(item: Item, label: "Pass" | "Partial" | "Fail"): string {
  const m = new RegExp(`\\*\\*${label}\\*\\*:?\\s*([^\\n]+)`).exec(item.body.verdict ?? "");
  return (m?.[1] ?? "").trim();
}

const HAND: Record<string, { summary: string; evidence: string; reason?: string; recommendations?: string }> = {
  "HA-003": {
    summary: "Nightly backups run, but nobody has ever restored one.",
    evidence: [
      "Backups exist and are recent:",
      "",
      "```text",
      "$ aws rds describe-db-snapshots --db-instance-identifier storefront-prod \\",
      "    --query 'DBSnapshots[-3:].[SnapshotCreateTime,Status]' --output text",
      "2026-11-29T03:04:11Z  available",
      "2026-11-30T03:04:09Z  available",
      "2026-12-01T03:04:13Z  available",
      "```",
      "",
      "No restore has been recorded. `docs/runbooks/` has no restore runbook. A search of the repo and the ops channel export for \"restore\" finds one message, from March, asking who knows how.",
    ].join("\n"),
    reason:
      "The item needs a restore that was tested in the last six months. A backup that has never been restored is a guess. The team lead confirmed no restore drill has been done.",
    recommendations:
      "1. Restore last night's snapshot into a new instance this week and time it.\n2. Write down the steps as a runbook while doing it.\n3. Put a restore drill in the calendar every six months.",
  },
  "RATE-004": {
    summary: "Login and password reset share the general limit of 300 requests a minute.",
    evidence: [
      "`src/middleware/rate-limit.ts:12` sets one limiter for every route:",
      "",
      "```ts",
      "export const limiter = rateLimit({ windowMs: 60_000, limit: 300 });",
      "```",
      "",
      "`src/routes/auth.ts` mounts `/login` and `/password/reset` with no limiter of their own. Against staging, 120 wrong passwords for one account in 40 seconds all returned `401`. None returned `429`.",
    ].join("\n"),
    reason:
      "An attacker can try 300 passwords a minute against any account. The item needs a tight limit on login, reset and other costly endpoints, counted per account as well as per address.",
    recommendations:
      "1. Add a limiter of 5 tries per account per 15 minutes on `/login` and `/password/reset`.\n2. Count by account and by IP address.\n3. Alert when one address hits the limit for many accounts.",
  },
  "HEALTH-001": {
    summary: "`GET /healthz` answers 200 in 4 ms without touching the database.",
    evidence: [
      "```text",
      "$ curl -s -o /dev/null -w '%{http_code} %{time_total}s\\n' https://staging.acme.example/healthz",
      "200 0.004s",
      "```",
      "",
      "`src/routes/health.ts:8` returns a static body. It runs before the auth middleware and makes no outside calls. The load balancer target group checks this path every 10 seconds.",
    ].join("\n"),
  },
  "SECRET-004": {
    summary: "No live secrets in the current tree, but nothing stops the next one.",
    evidence: [
      "```text",
      "$ gitleaks detect --redact --no-banner",
      "INF 1482 commits scanned.",
      "WRN leaks found: 1",
      "```",
      "",
      "The one finding is a Stripe test key in `scripts/seed.ts`, added in 2024 and since removed from the tree. It is a test-mode key. There is no pre-commit hook and no secret scanning step in `.github/workflows/`. GitHub push protection is off for this repository.",
    ].join("\n"),
    reason:
      "History is clean enough, but the item also asks for scanning that keeps it that way. There is none.",
    recommendations:
      "1. Turn on GitHub secret scanning and push protection.\n2. Add `gitleaks` to CI so a pull request fails when it adds a secret.\n3. Rotate the old test key anyway.",
  },
};

function sampleResult(item: Item, status: ResultStatus): string {
  const base = {
    item_id: item.id,
    title: item.title,
    status,
    severity: item.severity,
    section: item.section,
    audited_at: SAMPLE.date,
    auditor: "claude-sdk",
    confidence: "high" as const,
    checklist_version: catalog.version,
  };
  const hand = HAND[item.id];
  if (hand) return renderResult({ ...base, ...hand });

  const capture = item.body.evidence?.trim();
  const evidence =
    "_Sample data._ In a real audit this part holds what the auditor found: commands, output, files and lines." +
    (capture ? ` For this item it records:\n\n${capture}` : "");
  if (status === "pass") {
    return renderResult({ ...base, summary: verdictLine(item, "Pass") || "Meets the item.", evidence });
  }
  if (status === "partial") {
    const line = verdictLine(item, "Partial") || "Partly in place.";
    return renderResult({ ...base, summary: line, evidence, reason: line });
  }
  if (status === "fail") {
    const line = verdictLine(item, "Fail") || "Not in place.";
    return renderResult({ ...base, summary: line, evidence, reason: line });
  }
  if (status === "blocked") {
    return renderResult({
      ...base,
      confidence: "low",
      summary: "Could not check this without access the audit did not have. The result says what is needed.",
    });
  }
  return renderResult({ ...base, summary: "Does not apply to this project. The result says why." });
}

export interface SampleAudit {
  scorecard: Scorecard;
  results: AuditResult[];
  html: string;
}

let cached: SampleAudit | null = null;

export function sampleAudit(): SampleAudit {
  if (cached) return cached;
  const plan = planAudit(catalog, { scope: "project", stage: SAMPLE.stage, traits: SAMPLE.traits });
  const results: AuditResult[] = [];
  for (const item of plan.items) {
    if (WAIVED.has(item.id)) continue;
    const parsed = parseResult(sampleResult(item, statusFor(item)));
    if (!parsed.result || parsed.errors.length) {
      throw new Error(`Sample result for ${item.id} is invalid: ${parsed.errors.join("; ")}`);
    }
    results.push(parsed.result);
  }
  const waivers: Waiver[] = [];
  for (const id of WAIVED) {
    const w = parseWaiver(
      `---\nitem_id: ${id}\nstatus: waived\napproved_by: Dana Okafor (CTO)\napproved_at: 2026-10-14\nreview_date: 2027-04-14\n---\n\n## Reason\n\nWe accept this for now. It is on the plan for the second quarter.\n`,
    );
    if (w.waiver) waivers.push(w.waiver);
  }
  const scorecard = computeScore({
    catalog, plan, results, waivers, target: SAMPLE.target, date: SAMPLE.date,
  });
  const html = renderReportHtml({
    catalog,
    scorecard,
    results,
    targetName: SAMPLE.targetName,
    orgName: `${SAMPLE.org} (sample data)`,
    itemBaseUrl: "/checklist",
  });
  cached = { scorecard, results, html };
  return cached;
}
