import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Command } from "commander";
import pc from "picocolors";
import YAML from "yaml";
import {
  buildAuditPrompt,
  parseResult,
  renderReportHtml,
  renderSummaryMarkdown,
  loadRun,
  type Item,
} from "@cto-checklist/core";
import { getCatalog, getIndex, planFor, requireWorkspace, resolveTarget, runDir, today, type Target } from "../context.js";
import { getEngine, type Engine } from "../engines.js";
import { changedPaths, fingerprint } from "../integrity.js";
import { auditContext, scoreRun } from "./results.js";

interface Batch {
  label: string;
  section?: string;
  items: Item[];
}

/** Items that already have a valid result file in the run folder. */
function done(outDir: string, items: Item[]): { ok: Set<string>; problems: Map<string, string[]> } {
  const ok = new Set<string>();
  const problems = new Map<string, string[]>();
  for (const item of items) {
    const file = join(outDir, `${item.id}.md`);
    if (!existsSync(file)) continue;
    const parsed = parseResult(readFileSync(file, "utf8"), file);
    if (parsed.result && parsed.errors.length === 0) ok.add(item.id);
    else problems.set(item.id, parsed.errors);
  }
  return { ok, problems };
}

function ensureCode(wsRoot: string, target: Target): string | undefined {
  if (target.scope !== "project" || target.codePath) return target.codePath;
  const repo = target.project?.repo;
  if (!repo) return undefined;
  const dir = join(wsRoot, ".audit-tmp", target.id);
  if (existsSync(join(dir, ".git"))) {
    try { execFileSync("git", ["-C", dir, "pull", "--ff-only", "--quiet"], { stdio: "ignore" }); } catch { /* keep what we have */ }
    return dir;
  }
  mkdirSync(join(wsRoot, ".audit-tmp"), { recursive: true });
  console.log(pc.dim(`Cloning ${repo} …`));
  try {
    execFileSync("gh", ["repo", "clone", repo, dir, "--", "--depth", "200", "--quiet"], { stdio: "inherit" });
  } catch {
    execFileSync("git", ["clone", "--depth", "200", "--quiet", `https://github.com/${repo}.git`, dir], { stdio: "inherit" });
  }
  return dir;
}

async function pool<T>(jobs: (() => Promise<T>)[], size: number): Promise<T[]> {
  const results: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(size, jobs.length)) }, async () => {
      for (;;) {
        const i = next++;
        if (i >= jobs.length) return;
        results[i] = await jobs[i]!();
      }
    }),
  );
  return results;
}

export function registerAudit(program: Command): void {
  program
    .command("audit <target>")
    .description('Run an audit of "org" or a project with a coding agent, and write the results')
    .option("-s, --sections <list>", "only these sections (comma-separated)")
    .option("-i, --items <ids>", "only these items (comma-separated)")
    .option("--stage <stage>", "audit against this stage instead of the configured one")
    .option("--stable-only", "leave out items still marked as proposed")
    .option("--engine <name>", "claude-sdk (default), claude-code, codex, gemini or opencode", "claude-sdk")
    .option("--engine-cmd <command>", "any other agent command; {brief} is replaced with the brief's path")
    .option("--model <id>", "model to ask the engine for")
    .option("--concurrency <n>", "sections audited at the same time", "3")
    .option("--batch <n>", "most items handed to one agent run", "8")
    .option("--max-budget-usd <n>", "stop spending after this much (claude-sdk only)")
    .option("--date <date>", "audit date; reuse one to resume it", today())
    .option("--force", "re-audit items that already have a result for this date")
    .option("--dry-run", "show what would run, then stop")
    .option("--verbose", "print what the agents are doing")
    .action(async (name: string, o: {
      sections?: string; items?: string; stage?: string; stableOnly?: boolean; engine: string; engineCmd?: string;
      model?: string; concurrency: string; batch: string; maxBudgetUsd?: string; date: string; force?: boolean;
      dryRun?: boolean; verbose?: boolean;
    }) => {
      const ws = requireWorkspace();
      const catalog = getCatalog();
      const index = getIndex();
      const target = resolveTarget(ws, name);
      const plan = planFor(ws, target, o);
      if (!plan.items.length) throw new Error(`No items to audit for ${name}. See: cto-checklist plan ${name}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date)) throw new Error("--date must be YYYY-MM-DD");
      const engine: Engine = getEngine(o.engine, o.engineCmd);
      const outDir = runDir(ws, target, o.date);
      const batchSize = Math.max(1, Number(o.batch) || 8);
      const concurrency = Math.max(1, Number(o.concurrency) || 3);

      const already = o.force ? new Set<string>() : done(outDir, plan.items).ok;
      const todo = plan.items.filter((i) => !already.has(i.id));
      const batches: Batch[] = [];
      const bySection = new Map<string, Item[]>();
      for (const item of todo) bySection.set(item.section, [...(bySection.get(item.section) ?? []), item]);
      for (const [slug, items] of bySection) {
        const title = index.sections.get(slug)?.title ?? slug;
        const parts = Math.ceil(items.length / batchSize);
        for (let p = 0; p < parts; p++) {
          batches.push({
            label: parts > 1 ? `${title} (${p + 1}/${parts})` : title,
            section: slug,
            items: items.slice(p * batchSize, (p + 1) * batchSize),
          });
        }
      }

      console.log(`\n${pc.bold(target.name)}: ${plan.items.length} items apply` +
        (already.size ? `, ${already.size} already done for ${o.date}` : "") +
        `, ${todo.length} to audit in ${batches.length} run${batches.length === 1 ? "" : "s"} with ${pc.cyan(engine.id)}\n`);
      if (o.dryRun || !todo.length) {
        for (const b of batches) console.log(`  ${b.label.padEnd(40)} ${pc.dim(b.items.map((i) => i.id).join(" "))}`);
        if (!todo.length) console.log(`Nothing left to audit. Use --force to redo, or: cto-checklist report ${name}`);
        return;
      }

      const codePath = ensureCode(ws.root, target);
      if (target.scope === "project" && !codePath) {
        console.log(pc.yellow("No local code for this project (no `path` or `repo` in its file). Items that need the code will come back blocked.\n"));
      }
      const auditTarget: Target = { ...target, codePath };
      mkdirSync(outDir, { recursive: true });
      const briefDir = join(ws.root, ".audit-tmp", "briefs", `${target.id}-${o.date}`);
      mkdirSync(briefDir, { recursive: true });
      const manifestFile = join(outDir, "audit.yaml");
      const manifest: Record<string, unknown> = existsSync(manifestFile)
        ? (YAML.parse(readFileSync(manifestFile, "utf8")) as Record<string, unknown>) ?? {}
        : {};
      manifest.checklist_version = catalog.version;
      manifest.stage = plan.options.stage ?? "scale";
      manifest.auditor = engine.auditor(o.model);
      manifest.started_at ??= new Date().toISOString();
      writeFileSync(manifestFile, YAML.stringify(manifest));

      const before = codePath ? fingerprint(codePath, ws.root) : null;

      const abort = new AbortController();
      process.once("SIGINT", () => {
        console.log(pc.yellow("\nStopping. Results written so far are kept; run the same command to resume."));
        abort.abort();
      });
      const budget = o.maxBudgetUsd ? Number(o.maxBudgetUsd) : undefined;
      const perBatchBudget = budget ? budget / batches.length : undefined;
      let cost = 0;
      let finished = 0;
      const ctx = auditContext(ws, auditTarget, o.date, engine.auditor(o.model), false);

      const runBatch = async (batch: Batch, n: number): Promise<void> => {
        const section = batch.section ? index.sections.get(batch.section) : undefined;
        let items = batch.items;
        for (let attempt = 1; attempt <= 2 && items.length && !abort.signal.aborted; attempt++) {
          let brief = buildAuditPrompt(catalog, items, ctx, section);
          if (attempt === 2) {
            const { problems } = done(outDir, items);
            const notes = items.map((i) => `- ${i.id}: ${problems.get(i.id)?.join("; ") ?? "no result file was written"}`).join("\n");
            brief += `\n## This is a second pass\n\nThe first pass left these items without a valid result file. Finish them now.\n\n${notes}\n`;
          }
          const briefFile = join(briefDir, `${String(n).padStart(2, "0")}-${batch.section ?? "items"}${attempt > 1 ? "-retry" : ""}.md`);
          writeFileSync(briefFile, brief);
          const outcome = await engine.run({
            brief, briefFile, workspace: ws.root, codePath, outDir, label: batch.label, model: o.model,
            maxBudgetUsd: perBatchBudget, signal: abort.signal,
            onLog: (line) => { if (o.verbose) console.log(pc.dim(`  [${batch.label}] ${line}`)); },
          });
          cost += outcome.costUsd ?? 0;
          const state = done(outDir, items);
          const left = items.filter((i) => !state.ok.has(i.id));
          if (!outcome.ok) console.log(`${pc.red("✗")} ${batch.label}: ${outcome.error}`);
          if (!left.length || !outcome.ok && attempt === 2) { items = left; break; }
          items = left;
        }
        finished += 1;
        const state = done(outDir, batch.items);
        const mark = items.length ? pc.yellow("!") : pc.green("✓");
        const counts: Record<string, number> = {};
        for (const item of batch.items) {
          if (!state.ok.has(item.id)) continue;
          const st = parseResult(readFileSync(join(outDir, `${item.id}.md`), "utf8")).result!.frontmatter.status;
          counts[st] = (counts[st] ?? 0) + 1;
        }
        const summary = Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ") || "no results";
        console.log(`${mark} [${finished}/${batches.length}] ${batch.label.padEnd(38)} ${summary}` +
          (items.length ? pc.yellow(`  (${items.length} unfinished: ${items.map((i) => i.id).join(" ")})`) : ""));
      };

      await pool(batches.map((b, i) => () => runBatch(b, i + 1)), concurrency);

      // An audit only observes. Prove it: compare the code with how we found it.
      const after = before && codePath ? fingerprint(codePath, ws.root) : null;
      const touched = before && after ? changedPaths(before, after) : [];
      if (before && after) manifest.code_unchanged = touched.length === 0;
      if (touched.length) manifest.code_changed_paths = touched.slice(0, 50);

      manifest.finished_at = new Date().toISOString();
      if (cost) manifest.cost_usd = Math.round(((Number(manifest.cost_usd) || 0) + cost) * 100) / 100;
      writeFileSync(manifestFile, YAML.stringify(manifest));

      const scorecard = scoreRun(ws, target, o.date, { stage: o.stage, sections: o.sections, items: o.items, stableOnly: o.stableOnly });
      const full = !(o.sections || o.items);
      const run = loadRun(ws.root, target.id, o.date);
      if (full) {
        const input = {
          catalog, scorecard, results: run.results, targetName: target.name,
          orgName: target.scope === "project" ? ws.org.name : undefined,
          itemBaseUrl: `${catalog.homepage.replace(/\/$/, "")}/checklist`,
        };
        writeFileSync(join(outDir, "report.html"), renderReportHtml(input));
        writeFileSync(join(outDir, "SUMMARY.md"), renderSummaryMarkdown(input));
        writeFileSync(join(outDir, "scorecard.json"), JSON.stringify(scorecard, null, 2));
      }
      const t = scorecard.totals;
      console.log(`\n${pc.bold(`Score ${scorecard.score ?? "–"}/100, grade ${scorecard.grade ?? "–"}`)}` +
        `  ${t.pass} pass, ${t.partial} partial, ${t.fail} fail, ${t.blocked} blocked, ${t.unaudited} not checked` +
        (cost ? pc.dim(`  ·  about $${cost.toFixed(2)}`) : ""));
      if (scorecard.critical_failures.length) {
        console.log(pc.red(`${scorecard.critical_failures.length} critical failure(s): ${scorecard.critical_failures.map((c) => c.id).join(", ")}`));
      }
      if (touched.length) {
        console.log(pc.red(`\nFiles in the audited code changed while the audit ran (${touched.length}):`));
        for (const path of touched.slice(0, 15)) console.log(pc.red(`  ${path}`));
        if (touched.length > 15) console.log(pc.red(`  and ${touched.length - 15} more`));
        console.log(`An audit must not change the code. If you did not make these changes, the agent did.\nReview them with: git -C ${codePath} status`);
      } else if (before && after) {
        console.log(pc.dim("\nThe audited code is unchanged: same commit, same working tree as before the audit."));
      }
      console.log(`\nResults: ${relative(process.cwd(), outDir) || "."}`);
      console.log(full ? `Report:  cto-checklist report ${name} --open` : `Scored only the items you selected. Full picture: cto-checklist score ${name}`);
      if (abort.signal.aborted) process.exit(130);
    });
}
