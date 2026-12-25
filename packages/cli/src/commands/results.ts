import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { Command } from "commander";
import pc from "picocolors";
import {
  ORG_TARGET,
  STATUS_LABEL,
  buildAuditPrompt,
  computeScore,
  diffScorecards,
  listRuns,
  listTargets,
  loadRun,
  parseResult,
  renderReportHtml,
  renderSummaryMarkdown,
  type AuditContext,
  type OutcomeStatus,
  type Scorecard,
  type Workspace,
} from "@cto-checklist/core";
import {
  getCatalog,
  getIndex,
  planFor,
  requireWorkspace,
  resolveTarget,
  runDir,
  today,
  type PlanFlags,
  type Target,
} from "../context.js";
import { WAIVER_TEMPLATE } from "../templates.js";

const STATUS_COLOR: Record<OutcomeStatus, (s: string) => string> = {
  pass: pc.green, partial: pc.yellow, fail: pc.red, blocked: pc.magenta,
  waived: pc.blue, not_applicable: pc.blue, unaudited: pc.dim,
};

export function pickRun(ws: Workspace, target: Target, date?: string): string {
  const runs = listRuns(ws.root, target.id);
  if (date) {
    if (!runs.includes(date)) {
      throw new Error(`No audit of ${target.id} dated ${date}.${runs.length ? ` Available: ${runs.join(", ")}` : ""}`);
    }
    return date;
  }
  const last = runs[runs.length - 1];
  if (!last) throw new Error(`No audits of "${target.id}" yet. Run: cto-checklist audit ${target.id === ORG_TARGET ? "org" : target.id}`);
  return last;
}

export function scoreRun(ws: Workspace, target: Target, date: string, flags: PlanFlags = {}): Scorecard {
  const run = loadRun(ws.root, target.id, date);
  const stage = flags.stage ?? (typeof run.manifest.stage === "string" ? run.manifest.stage : undefined);
  const plan = planFor(ws, target, { ...flags, stage });
  return computeScore({
    catalog: getCatalog(), plan, results: run.results, waivers: ws.waivers,
    target: target.id, date, today: today(),
  });
}

export function auditContext(ws: Workspace, target: Target, date: string, auditor: string, interactive: boolean): AuditContext {
  const { name: _n, slug: _s, stage: _st, created_at: _c, configured_by: _cb, ...orgFacts } = ws.org as Record<string, unknown>;
  const facts: Record<string, unknown> = { Organisation: ws.org.name };
  if (target.project) {
    const { name: _pn, repo: _r, path: _p, urls: _u, scope: _sc, ...rest } = target.project as Record<string, unknown>;
    Object.assign(facts, rest);
  }
  Object.assign(facts, orgFacts);
  return {
    target: target.id,
    targetName: target.name,
    scope: target.scope,
    codePath: target.codePath,
    repo: target.project?.repo,
    urls: target.project?.urls,
    facts,
    outDir: runDir(ws, target, date),
    date,
    auditor,
    interactive,
    validateCommand: `cto-checklist validate ${target.scope === "org" ? "org" : target.id} --date ${date}`,
  };
}

function printScore(s: Scorecard, name: string): void {
  const gradeColor = s.grade === null ? pc.dim : "AB".includes(s.grade) ? pc.green : s.grade === "C" ? pc.yellow : pc.red;
  console.log(`\n${pc.bold(name)}  ${pc.dim(`${s.date} · ${s.stage} stage · checklist v${s.checklist_version}`)}`);
  console.log(`\n  ${gradeColor(pc.bold(`Grade ${s.grade ?? "–"}`))}   Score ${pc.bold(String(s.score ?? "–"))}/100   Coverage ${s.coverage}%`);
  if (s.grade_note) console.log(`  ${pc.red(s.grade_note)}`);
  const t = s.totals;
  console.log(
    `  ${pc.green(`${t.pass} pass`)}  ${pc.yellow(`${t.partial} partial`)}  ${pc.red(`${t.fail} fail`)}  ` +
      `${pc.magenta(`${t.blocked} blocked`)}  ${pc.dim(`${t.unaudited} not checked`)}  ${pc.blue(`${t.waived + t.not_applicable} waived/n.a.`)}`,
  );
  console.log(pc.bold("\n  By domain"));
  for (const d of s.by_domain) {
    const filled = d.score === null ? 0 : Math.round(d.score / 5);
    const meter = d.score === null ? pc.dim("·".repeat(20)) : pc.green("█".repeat(filled)) + pc.dim("░".repeat(20 - filled));
    console.log(`  ${d.title.padEnd(24)} ${meter} ${String(d.score ?? "–").padStart(3)}  ${pc.dim(`${d.fail} fail, ${d.partial} partial`)}`);
  }
  if (s.critical_failures.length) {
    console.log(pc.bold(pc.red(`\n  Critical failures (${s.critical_failures.length})`)));
    for (const o of s.critical_failures) console.log(`  ${pc.cyan(o.id.padEnd(11))} ${o.title}`);
  }
  const rest = s.fixes.filter((o) => !(o.severity === "critical" && o.status === "fail")).slice(0, 8);
  if (rest.length) {
    console.log(pc.bold("\n  Fix next"));
    for (const o of rest) console.log(`  ${pc.cyan(o.id.padEnd(11))} ${STATUS_COLOR[o.status](STATUS_LABEL[o.status].padEnd(8))} ${o.title}`);
  }
  for (const w of s.warnings.slice(0, 6)) console.log(pc.dim(`\n  note: ${w}`));
  console.log("");
}

export function registerResults(program: Command): void {
  program
    .command("prompt <target>")
    .description("Print a complete audit brief to paste into, or pipe to, any coding agent")
    .option("-s, --section <slug>", "one section")
    .option("-i, --items <ids>", "specific items (comma-separated)")
    .option("--stage <stage>", "override the stage")
    .option("--date <date>", "audit date (YYYY-MM-DD)", today())
    .option("--auditor <name>", "what to record as the auditor", "agent")
    .option("--headless", "tell the agent nobody is available to answer questions")
    .action((name: string, o: { section?: string; items?: string; stage?: string; date: string; auditor: string; headless?: boolean }) => {
      const ws = requireWorkspace();
      const target = resolveTarget(ws, name);
      const plan = planFor(ws, target, { sections: o.section, items: o.items, stage: o.stage });
      if (!plan.items.length) throw new Error("No items match. Check the section or item ids with: cto-checklist plan " + name);
      const section = o.section ? getIndex().section(o.section) : undefined;
      const ctx = auditContext(ws, target, o.date, o.auditor, !o.headless);
      process.stdout.write(buildAuditPrompt(getCatalog(), plan.items, ctx, section));
    });

  program
    .command("validate [target]")
    .description("Check result files for format errors (a target, a folder or a single file)")
    .option("--date <date>", "audit date (defaults to the latest)")
    .action((name: string | undefined, o: { date?: string }) => {
      const files: string[] = [];
      let label = "";
      if (name && name !== "org" && existsSync(resolve(name))) {
        const p = resolve(name);
        label = p;
        files.push(...collect(p));
      } else {
        const ws = requireWorkspace();
        const targets = name ? [resolveTarget(ws, name)] : listTargets(ws.root).map((t) => resolveTarget(ws, t === ORG_TARGET ? "org" : t));
        for (const t of targets) {
          const dir = runDir(ws, t, pickRun(ws, t, o.date));
          files.push(...collect(dir));
          label = label ? "workspace" : relative(process.cwd(), dir) || dir;
        }
      }
      const index = getIndex();
      let errors = 0;
      let warnings = 0;
      for (const file of files) {
        const parsed = parseResult(readFileSync(file, "utf8"), file);
        const errs = [...parsed.errors];
        if (parsed.result && !index.resolve(parsed.result.frontmatter.item_id, parsed.result.frontmatter.section)) {
          errs.push(`${parsed.result.frontmatter.item_id} is not an item in checklist v${getCatalog().version}`);
        }
        for (const e of errs) console.log(`${pc.red("error")} ${pc.dim(relative(process.cwd(), file))} ${e}`);
        for (const w of parsed.warnings) console.log(`${pc.yellow("warn ")} ${pc.dim(relative(process.cwd(), file))} ${w}`);
        errors += errs.length;
        warnings += parsed.warnings.length;
      }
      console.log(`${label}: ${files.length} result file(s), ${errors} error(s), ${warnings} warning(s)`);
      if (errors) process.exit(1);
    });

  program
    .command("score <target>")
    .description("Print the scorecard for an audit")
    .option("--date <date>", "audit date (defaults to the latest)")
    .option("--stage <stage>", "score against a different stage")
    .option("--json", "print JSON")
    .action((name: string, o: { date?: string; stage?: string; json?: boolean }) => {
      const ws = requireWorkspace();
      const target = resolveTarget(ws, name);
      const s = scoreRun(ws, target, pickRun(ws, target, o.date), { stage: o.stage });
      if (o.json) console.log(JSON.stringify(s, null, 2));
      else printScore(s, target.name);
    });

  program
    .command("report <target>")
    .description("Build a standalone HTML report (and a Markdown summary) for an audit")
    .option("--date <date>", "audit date (defaults to the latest)")
    .option("--out <file>", "where to write the HTML (defaults to the audit folder)")
    .option("--open", "open the report in your browser")
    .action((name: string, o: { date?: string; out?: string; open?: boolean }) => {
      const ws = requireWorkspace();
      const target = resolveTarget(ws, name);
      const date = pickRun(ws, target, o.date);
      const catalog = getCatalog();
      const scorecard = scoreRun(ws, target, date);
      const run = loadRun(ws.root, target.id, date);
      const runs = listRuns(ws.root, target.id);
      const prev = runs[runs.indexOf(date) - 1];
      const diff = prev ? diffScorecards(scoreRun(ws, target, prev), scorecard) : null;
      const input = {
        catalog, scorecard, results: run.results, targetName: target.name,
        orgName: target.scope === "project" ? ws.org.name : undefined, diff,
        itemBaseUrl: `${catalog.homepage.replace(/\/$/, "")}/checklist`,
      };
      const dir = runDir(ws, target, date);
      const out = o.out ? resolve(o.out) : join(dir, "report.html");
      writeFileSync(out, renderReportHtml(input));
      writeFileSync(join(dir, "SUMMARY.md"), renderSummaryMarkdown(input));
      writeFileSync(join(dir, "scorecard.json"), JSON.stringify(scorecard, null, 2));
      console.log(`Report:  ${relative(process.cwd(), out)}`);
      console.log(`Summary: ${relative(process.cwd(), join(dir, "SUMMARY.md"))}`);
      if (o.open) {
        const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
        execFile(cmd, [out], () => {});
      }
    });

  program
    .command("diff <target> [from] [to]")
    .description("Compare two audits of the same target (defaults to the last two)")
    .option("--json", "print JSON")
    .action((name: string, from: string | undefined, to: string | undefined, o: { json?: boolean }) => {
      const ws = requireWorkspace();
      const target = resolveTarget(ws, name);
      const runs = listRuns(ws.root, target.id);
      const b = to ?? (from && runs.includes(from) && !to ? runs[runs.length - 1] : runs[runs.length - 1]);
      const a = from ?? runs[runs.length - 2];
      if (!a || !b || a === b) throw new Error(`Need two audits of ${target.id} to compare. Found: ${runs.join(", ") || "none"}`);
      const d = diffScorecards(scoreRun(ws, target, pickRun(ws, target, a)), scoreRun(ws, target, pickRun(ws, target, b)));
      if (o.json) return void console.log(JSON.stringify(d, null, 2));
      console.log(`\n${pc.bold(target.name)}  ${d.from.date} → ${d.to.date}`);
      console.log(`  Score ${d.from.score ?? "–"} → ${pc.bold(String(d.to.score ?? "–"))}   Grade ${d.from.grade ?? "–"} → ${pc.bold(d.to.grade ?? "–")}\n`);
      const show = (title: string, rows: { id: string; title: string; from?: OutcomeStatus; to: OutcomeStatus }[], color: (s: string) => string) => {
        if (!rows.length) return;
        console.log(color(pc.bold(`  ${title} (${rows.length})`)));
        for (const r of rows) console.log(`  ${pc.cyan(r.id.padEnd(11))} ${r.title}  ${pc.dim(`${r.from ? STATUS_LABEL[r.from] + " → " : ""}${STATUS_LABEL[r.to]}`)}`);
        console.log("");
      };
      show("Got worse", d.regressed, pc.red);
      show("Improved", d.improved, pc.green);
      show("Checked for the first time", d.newly_audited, pc.dim);
      if (!d.regressed.length && !d.improved.length && !d.newly_audited.length) console.log("  No verdict changed.\n");
    });

  program
    .command("waive <id>")
    .description("Record a decision not to meet an item, with a reason and a review date")
    .requiredOption("--by <name>", 'who approved it, e.g. "Jane Doe (CTO)"')
    .requiredOption("--reason <text>", "why this is acceptable")
    .option("--project <slugs>", "limit to these projects (comma-separated); default is everything")
    .option("--not-applicable", "record as not applicable instead of an accepted risk")
    .option("--review <date>", "when to look at it again (default: one year from today)")
    .action((id: string, o: { by: string; reason: string; project?: string; notApplicable?: boolean; review?: string }) => {
      const ws = requireWorkspace();
      const item = getIndex().resolve(id.toUpperCase());
      if (!item) throw new Error(`Unknown item "${id}".`);
      const projects = o.project?.split(",").map((s) => s.trim()).filter(Boolean);
      for (const p of projects ?? []) if (p !== ORG_TARGET && !ws.projects.has(p)) throw new Error(`No project "${p}" in this workspace.`);
      const date = today();
      const review = o.review ?? `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(review)) throw new Error("--review must be YYYY-MM-DD");
      const dir = join(ws.root, "waivers");
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${item.id}.md`);
      if (existsSync(file)) throw new Error(`${relative(process.cwd(), file)} already exists. Edit it, or delete it first.`);
      writeFileSync(file, WAIVER_TEMPLATE({
        id: item.id, title: item.title, status: o.notApplicable ? "not_applicable" : "waived",
        appliesTo: projects, by: o.by, date, review, reason: o.reason,
      }));
      console.log(`${pc.green("Waived")} ${item.id} (${item.title}) until review on ${review}`);
      console.log(pc.dim(`  ${relative(process.cwd(), file)}`));
      if (item.severity === "critical") console.log(pc.yellow("  This is a critical item. Make sure the reason would survive an incident review."));
    });
}

function collect(path: string): string[] {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  // Result files only: <ITEM-ID>.md directly inside the folder.
  return readdirSync(path).filter((n) => /^[A-Z][A-Z0-9]*-\d{3}\.md$/.test(n)).sort().map((n) => join(path, n));
}
