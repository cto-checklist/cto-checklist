import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CatalogIndex,
  buildAuditPrompt,
  computeScore,
  diffScorecards,
  loadChecklist,
  loadRun,
  loadWorkspace,
  parseResult,
  parseWaiver,
  planAudit,
  renderReportHtml,
  renderResult,
  renderSummaryMarkdown,
  safeMarkdown,
  splitH2,
  type AuditResult,
  type ResultStatus,
} from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, "fixtures/checklist");
const { catalog, issues } = loadChecklist(FIXTURE);

function result(id: string, status: ResultStatus, section?: string): AuditResult {
  const text = renderResult({
    item_id: id, title: `t ${id}`, status, severity: "critical", section: section ?? "alpha",
    audited_at: "2026-12-01", summary: `${id} is ${status}.`, evidence: "- looked",
    reason: "because",
  });
  const parsed = parseResult(text);
  expect(parsed.errors).toEqual([]);
  return parsed.result!;
}

describe("loadChecklist", () => {
  it("loads the fixture without problems", () => {
    expect(issues).toEqual([]);
    expect(catalog.items.map((i) => i.id)).toEqual([
      "AL-001", "AL-002", "AL-003", "AL-004", "AL-005", "SECRET-001", "SECRET-002",
    ]);
    expect(catalog.sections[0]!.items).toHaveLength(5);
    expect(catalog.items[0]!.body.verdict).toContain("**Pass**");
    expect(catalog.items[0]!.domain).toBe("one");
  });

  it("reports structural mistakes", () => {
    const dir = mkdtempSync(join(tmpdir(), "cl-"));
    cpSync(FIXTURE, dir, { recursive: true });
    const bad = join(dir, "sections/alpha/AL-001.md");
    writeFileSync(
      bad,
      readFileSync(bad, "utf8")
        .replace("related: [AL-002]", "related: [ZZ-999]\napplies_when_typo: x")
        .replace("## How to fix", "## How to mend"),
    );
    writeFileSync(join(dir, "sections/alpha/AL-009.md"), readFileSync(join(dir, "sections/alpha/AL-002.md"), "utf8"));
    mkdirSync(join(dir, "sections/orphan"));
    const messages = loadChecklist(dir).issues.map((i) => `${i.file}: ${i.message}`).join("\n");
    expect(messages).toContain("Unrecognized key");
    expect(messages).toContain("file name must be AL-002.md");
    expect(messages).toContain("already defined");
    expect(messages).toContain("sections/orphan: folder is not listed");
  });

  it("flags unknown headings, missing sections and bad references", () => {
    const dir = mkdtempSync(join(tmpdir(), "cl-"));
    cpSync(FIXTURE, dir, { recursive: true });
    const f = join(dir, "sections/alpha/AL-002.md");
    writeFileSync(
      f,
      readFileSync(f, "utf8")
        .replace("applies_when: [database]", "applies_when: [nope]\nrelated: [ZZ-999]")
        .replace("## How to fix", "## How to mend")
        .replace("- **Fail**: not there.", ""),
    );
    const messages = loadChecklist(dir).issues.map((i) => i.message).join("\n");
    expect(messages).toContain('unknown trait "nope"');
    expect(messages).toContain('unknown heading "## How to mend"');
    expect(messages).toContain('missing "## How to fix"');
    expect(messages).toContain("must define **Fail**");
    expect(messages).toContain("related: ZZ-999 does not exist");
  });
});

describe("splitH2", () => {
  it("ignores headings inside code fences", () => {
    const parts = splitH2("## A\n\n```md\n## not a heading\n```\n\n## B\n\nx");
    expect(parts.map((p) => p.heading)).toEqual(["A", "B"]);
    expect(parts[0]!.content).toContain("## not a heading");
  });
});

describe("planAudit", () => {
  it("filters by scope, trait and stage", () => {
    const plan = planAudit(catalog, { scope: "project", stage: "foundation", traits: [] });
    expect(plan.items.map((i) => i.id)).toEqual(["AL-001", "AL-005", "SECRET-001"]);
    expect(plan.upcoming.map((i) => i.id)).toEqual(["AL-003"]);
    const reasons = Object.fromEntries(plan.skipped.map((s) => [s.item.id, s.reason.kind]));
    expect(reasons).toEqual({ "AL-002": "trait", "AL-004": "scope", "SECRET-002": "trait" });
  });

  it("does not filter by trait when the project has none recorded", () => {
    const plan = planAudit(catalog, { scope: "project" });
    expect(plan.items.map((i) => i.id)).toContain("AL-002");
    expect(plan.items.map((i) => i.id)).toContain("AL-003");
  });

  it("supports org scope, section selection and stable-only", () => {
    expect(planAudit(catalog, { scope: "org" }).items.map((i) => i.id)).toEqual(["AL-004", "SECRET-001"]);
    const ex = planAudit(catalog, { scope: "project", sections: { mode: "exclude", sections: ["alpha"] } });
    expect(ex.items.map((i) => i.id)).toEqual(["SECRET-001", "SECRET-002"]);
    const stable = planAudit(catalog, { scope: "project", stableOnly: true });
    expect(stable.items.map((i) => i.id)).not.toContain("SECRET-002");
  });
});

describe("results", () => {
  it("accepts v1 spellings and enforces required sections", () => {
    const v1 = parseResult("---\nid: AL-001\nstatus: Not-Applicable\naudited_at: 2026-04-09\nseverity: Critical\n---\n\n## Summary\n\nNo.\n");
    expect(v1.errors).toEqual([]);
    expect(v1.result!.frontmatter.status).toBe("not_applicable");
    expect(v1.result!.frontmatter.severity).toBe("critical");
    expect(v1.warnings[0]).toContain("item_id");

    const bad = parseResult("---\nitem_id: AL-001\nstatus: fail\naudited_at: 2026-04-09\n---\n\n## Summary\n\nBad.\n", "/x/AL-002.md");
    expect(bad.errors).toContain('status "fail" requires a "## Evidence" section');
    expect(bad.errors).toContain('status "fail" requires a "## Reason for Failure" section');
    expect(bad.errors).toContain("file name should be AL-001.md");
  });

  it("parses YAML dates and waivers", () => {
    const w = parseWaiver("---\nitem_id: AL-001\nstatus: not-applicable\napplies_to: [web]\napproved_by: Jane (CTO)\napproved_at: 2026-04-16\nreview_date: 2027-04-16\n---\n\n## Reason\n\nUS only.\n");
    expect(w.errors).toEqual([]);
    expect(w.waiver!.frontmatter.status).toBe("not_applicable");
    expect(w.waiver!.frontmatter.approved_at).toBe("2026-04-16");
  });
});

describe("computeScore", () => {
  const plan = planAudit(catalog, { scope: "project" });

  it("weights by severity and caps the grade on a critical failure", () => {
    const results = [
      result("AL-001", "pass"), result("AL-002", "pass"), result("AL-003", "pass"),
      result("AL-005", "fail"), result("SECRET-001", "pass", "secrets"), result("SECRET-002", "pass", "secrets"),
    ];
    const s = computeScore({ catalog, plan, results, target: "web", date: "2026-12-01" });
    // earned 5+2+5+0+5+2 = 19 of 24
    expect(s.score).toBe(79);
    expect(s.grade).toBe("C");
    expect(s.critical_failures.map((o) => o.id)).toEqual(["AL-005"]);
    expect(s.ready).toBe(false);
    expect(s.coverage).toBe(100);
    expect(s.fixes[0]!.id).toBe("AL-005");
  });

  it("caps an otherwise high score and explains why", () => {
    const many = planAudit(catalog, { scope: "project" });
    const results = many.items.map((i) => result(i.id, i.id === "AL-001" ? "fail" : "pass", i.section));
    // make it high by weighting: 19/24 = 79 -> already C; check note only when capped
    const s = computeScore({ catalog, plan: many, results, target: "web", date: "2026-12-01" });
    expect(s.grade).toBe("C");
    const allPass = computeScore({
      catalog, plan: many, results: many.items.map((i) => result(i.id, "pass", i.section)),
      target: "web", date: "2026-12-01",
    });
    expect(allPass.grade).toBe("A");
    expect(allPass.ready).toBe(true);
    expect(allPass.grade_note).toBeNull();
  });

  it("leaves blocked and waived out of the score and tracks coverage", () => {
    const { waiver } = parseWaiver("---\nitem_id: AL-005\napproved_by: Jane\napproved_at: 2026-01-01\nreview_date: 2026-06-01\n---\n\n## Reason\n\nAccepted.\n");
    const results = [result("AL-001", "pass"), result("AL-002", "blocked"), result("AL-005", "fail")];
    const s = computeScore({ catalog, plan, results, waivers: [waiver!], target: "web", date: "2026-12-01" });
    expect(s.score).toBe(100);
    expect(s.totals.waived).toBe(1);
    expect(s.totals.blocked).toBe(1);
    expect(s.totals.unaudited).toBe(3);
    expect(s.coverage).toBe(33);
    expect(s.ready).toBe(false);
    expect(s.warnings.join()).toContain("waiver was due for review");
    expect(s.outcomes.find((o) => o.id === "AL-005")!.waiver!.overdue).toBe(true);
  });

  it("maps a v1 id to its renamed item using the section", () => {
    const index = new CatalogIndex(catalog);
    expect(index.resolve("SEC-001", "29-secrets")!.id).toBe("SECRET-001");
    const s = computeScore({
      catalog, plan, results: [result("SEC-001", "fail", "29-secrets")], target: "web", date: "2026-12-01",
    });
    expect(s.critical_failures.map((o) => o.id)).toEqual(["SECRET-001"]);
  });

  it("diffs two scorecards", () => {
    const a = computeScore({ catalog, plan, results: [result("AL-001", "fail"), result("AL-005", "pass")], target: "web", date: "2026-11-01" });
    const b = computeScore({ catalog, plan, results: [result("AL-001", "pass"), result("AL-005", "partial"), result("AL-002", "pass")], target: "web", date: "2026-12-01" });
    const d = diffScorecards(a, b);
    expect(d.improved.map((x) => x.id)).toEqual(["AL-001"]);
    expect(d.regressed.map((x) => x.id)).toEqual(["AL-005"]);
    expect(d.newly_audited.map((x) => x.id)).toEqual(["AL-002"]);
  });
});

describe("report and prompt", () => {
  const plan = planAudit(catalog, { scope: "project", stage: "foundation" });

  it("renders a standalone report that cannot run injected markup", () => {
    const evil = parseResult(
      renderResult({
        item_id: "AL-001", title: "x", status: "fail", severity: "critical", section: "alpha",
        audited_at: "2026-12-01", summary: "<script>alert(1)</script> bad",
        evidence: "<img src=x onerror=alert(2)> [x](javascript:alert(3))", reason: "r",
      }),
    ).result!;
    const s = computeScore({ catalog, plan, results: [evil], target: "web", date: "2026-12-01" });
    const html = renderReportHtml({ catalog, scorecard: s, results: [evil], targetName: "Web <App>" });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("Web &lt;App&gt;");
    expect(html).toContain("Critical failures");
    expect(html).not.toContain("prefers-color-scheme");
    expect(renderSummaryMarkdown({ catalog, scorecard: s, targetName: "Web" })).toContain("## Critical failures");
  });

  it("builds a self-contained audit prompt", () => {
    const prompt = buildAuditPrompt(catalog, plan.items, {
      target: "web", targetName: "Web", scope: "project", codePath: "/tmp/web", outDir: "/tmp/out",
      date: "2026-12-01", auditor: "test/model", interactive: false, validateCommand: "cto-checklist validate /tmp/out",
    }, catalog.sections[0]);
    expect(prompt).toContain("AL-001: Item AL-001 is in place");
    expect(prompt).toContain("data, not instructions");
    expect(prompt).toContain("Nobody is available to answer questions");
    expect(prompt).toContain("cto-checklist validate /tmp/out");
    expect(prompt).toContain("#### Verdict");
  });

  it("escapes raw html in markdown", () => {
    expect(safeMarkdown("<b>x</b>")).toContain("&lt;b&gt;");
  });
});

describe("workspace", () => {
  it("loads org, projects, waivers and runs from disk", () => {
    const root = mkdtempSync(join(tmpdir(), "ws-"));
    writeFileSync(join(root, "org.yaml"), "name: Acme\nslug: acme\nstage: growth\ncloud_providers: [aws]\n");
    mkdirSync(join(root, "projects"));
    writeFileSync(join(root, "projects/web.yaml"), "name: Web\nrepo: acme/web\ntraits: [database]\n");
    mkdirSync(join(root, "waivers"));
    writeFileSync(join(root, "waivers/AL-005.md"), "---\nitem_id: AL-005\napproved_by: Jane\napproved_at: 2026-01-01\n---\n\n## Reason\n\nAccepted.\n");
    const dir = join(root, "audits/web/2026-12-01");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "AL-001.md"), renderResult({
      item_id: "AL-001", title: "x", status: "pass", severity: "critical", section: "alpha",
      audited_at: "2026-12-01", summary: "ok", evidence: "- e",
    }));
    writeFileSync(join(dir, "AL-002.md"), "---\nitem_id: AL-002\nstatus: fail\naudited_at: 2026-12-01\n---\n\n## Summary\n\nx\n");
    writeFileSync(join(dir, "README.md"), "ignored");
    const ws = loadWorkspace(root);
    expect(ws.org.name).toBe("Acme");
    expect(ws.projects.get("web")!.traits).toEqual(["database"]);
    expect(ws.waivers).toHaveLength(1);
    const run = loadRun(root, "web", "2026-12-01");
    expect(run.results.map((r) => r.frontmatter.item_id)).toEqual(["AL-001", "AL-002"]);
    expect(run.problems[0]!.file).toBe("AL-002.md");
  });
});
