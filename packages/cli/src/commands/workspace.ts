import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { Command } from "commander";
import pc from "picocolors";
import YAML from "yaml";
import { STAGES, describeSkip, type Stage } from "@cto-checklist/core";
import { getCatalog, planFor, requireWorkspace, resolveTarget } from "../context.js";
import { detectTraits } from "../detect.js";
import { WORKSPACE_AGENTS_MD, WORKSPACE_README } from "../templates.js";

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function checkStage(stage: string | undefined): Stage | undefined {
  if (stage === undefined) return undefined;
  if (!(STAGES as readonly string[]).includes(stage)) {
    throw new Error(`Unknown stage "${stage}". Use one of: ${STAGES.join(", ")}.`);
  }
  return stage as Stage;
}

export function registerWorkspace(program: Command): void {
  program
    .command("init [dir]")
    .description("Create an audit workspace: a folder (ideally its own git repo) that holds your results")
    .requiredOption("--name <name>", "organisation name")
    .option("--stage <stage>", "foundation, growth or scale", "growth")
    .action((dir: string | undefined, o: { name: string; stage: string }) => {
      const root = resolve(dir ?? ".");
      if (existsSync(join(root, "org.yaml"))) {
        throw new Error(`${join(root, "org.yaml")} already exists. This is already a workspace.`);
      }
      const stage = checkStage(o.stage)!;
      mkdirSync(root, { recursive: true });
      for (const d of ["projects", "audits", "waivers"]) {
        mkdirSync(join(root, d), { recursive: true });
        writeFileSync(join(root, d, ".gitkeep"), "");
      }
      const org = { name: o.name, slug: slugify(o.name), stage, created_at: new Date().toISOString() };
      writeFileSync(
        join(root, "org.yaml"),
        `# Facts about the organisation. Auditors read this for context.\n` +
          YAML.stringify(org) +
          `\n# Optional, free-form. Anything here is passed to the auditor.\n# cloud_providers: [aws]\n# source_control: { provider: github, org: acme }\n# ci_cd: github-actions\n# observability: { errors: sentry, monitoring: datadog }\n`,
      );
      writeFileSync(join(root, "README.md"), WORKSPACE_README(o.name));
      writeFileSync(join(root, "AGENTS.md"), WORKSPACE_AGENTS_MD);
      writeFileSync(join(root, "CLAUDE.md"), "@AGENTS.md\n");
      if (!existsSync(join(root, ".gitignore"))) {
        writeFileSync(join(root, ".gitignore"), ".DS_Store\n.env\n.audit-tmp/\n");
      }
      console.log(`${pc.green("Created")} audit workspace for ${pc.bold(o.name)} in ${root}\n`);
      console.log("Next:");
      console.log(`  cd ${relative(process.cwd(), root) || "."}`);
      console.log("  git init                                   # your results live in your own repo");
      console.log("  cto-checklist project add api --path ../api # tell it what to audit");
      console.log("  cto-checklist audit api                    # run the audit");
    });

  const project = program.command("project").description("Manage the projects in this workspace");

  project
    .command("add <slug>")
    .description("Add a project (a codebase or deployed service) to audit")
    .option("--name <name>", "display name")
    .option("--path <dir>", "where the code is checked out (relative to the workspace, or absolute)")
    .option("--repo <owner/name>", "GitHub repository")
    .option("--stage <stage>", "foundation, growth or scale (defaults to the organisation's)")
    .option("--traits <list>", "comma-separated traits, instead of detecting them")
    .option("--url <name=url...>", "deployed URLs, e.g. production=https://app.example.com")
    .option("--force", "overwrite an existing project file")
    .action((slug: string, o: { name?: string; path?: string; repo?: string; stage?: string; traits?: string; url?: string[]; force?: boolean }) => {
      const ws = requireWorkspace();
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
        throw new Error("Project slug must be lowercase letters, digits and dashes, e.g. billing-api.");
      }
      const file = join(ws.root, "projects", `${slug}.yaml`);
      if (existsSync(file) && !o.force) throw new Error(`${file} already exists. Use --force to replace it.`);
      const catalog = getCatalog();
      const known = Object.keys(catalog.traits);
      let traits: string[] | undefined;
      let evidence: Record<string, string> = {};
      if (o.traits !== undefined) {
        traits = o.traits.split(",").map((t) => t.trim()).filter(Boolean);
        const bad = traits.filter((t) => !known.includes(t));
        if (bad.length) throw new Error(`Unknown trait(s): ${bad.join(", ")}.\nKnown traits: ${known.join(", ")}`);
      } else if (o.path) {
        const abs = resolve(ws.root, o.path);
        if (!existsSync(abs)) throw new Error(`Path not found: ${abs}`);
        const d = detectTraits(abs);
        const found = d.traits.filter((t) => known.includes(t));
        // Finding nothing usually means an unfamiliar stack, not an empty project.
        // Leave traits unset so nothing is silently skipped.
        traits = found.length ? found : undefined;
        evidence = d.evidence;
      }
      const urls: Record<string, string> = {};
      for (const pair of o.url ?? []) {
        const i = pair.indexOf("=");
        if (i < 1) throw new Error(`--url expects name=url, got "${pair}"`);
        urls[pair.slice(0, i)] = pair.slice(i + 1);
      }
      const data: Record<string, unknown> = { name: o.name ?? slug };
      if (o.repo) data.repo = o.repo;
      if (o.path) data.path = o.path;
      const stage = checkStage(o.stage);
      if (stage) data.stage = stage;
      if (traits) data.traits = traits;
      if (Object.keys(urls).length) data.urls = urls;
      mkdirSync(join(ws.root, "projects"), { recursive: true });
      const header =
        `# ${data.name}\n# Traits decide which checklist items apply. Edit the list if it is wrong.\n` +
        `# All traits: ${known.join(", ")}\n`;
      writeFileSync(file, header + YAML.stringify(data));
      console.log(`${pc.green("Added")} project ${pc.bold(slug)} → ${relative(process.cwd(), file)}`);
      if (traits && o.traits === undefined) {
        console.log("\nDetected traits (check them, then edit the file if needed):");
        for (const t of traits) console.log(`  ${pc.cyan(t.padEnd(18))} ${pc.dim(evidence[t] ?? "")}`);
        if (!traits.length) console.log(pc.dim("  none found"));
      }
      if (!traits) {
        console.log(pc.yellow("\nNo traits recorded, so every project item will be audited."));
        console.log(pc.dim(`Edit ${relative(process.cwd(), file)} and add a \`traits:\` list to skip what does not apply.`));
      }
      const target = resolveTarget(requireWorkspace(), slug);
      const plan = planFor(requireWorkspace(), target);
      console.log(`\n${plan.items.length} items apply. Run: cto-checklist audit ${slug}`);
    });

  project
    .command("list")
    .description("List projects and their latest audit")
    .action(() => {
      const ws = requireWorkspace();
      if (!ws.projects.size) return void console.log("No projects yet. Add one: cto-checklist project add <slug> --path <dir>");
      for (const [slug, p] of ws.projects) {
        console.log(`${pc.cyan(slug.padEnd(24))} ${p.name}  ${pc.dim((p.traits ?? []).join(", "))}`);
      }
    });

  program
    .command("plan <target>")
    .description('Show which items apply to a target ("org" or a project) and why others are skipped')
    .option("--stage <stage>", "override the stage")
    .option("--sections <list>", "only these sections (comma-separated)")
    .option("--stable-only", "leave out items still marked as proposed")
    .option("--json", "print JSON")
    .action((name: string, o: { stage?: string; sections?: string; stableOnly?: boolean; json?: boolean }) => {
      const ws = requireWorkspace();
      const target = resolveTarget(ws, name);
      const plan = planFor(ws, target, o);
      if (o.json) {
        return void console.log(JSON.stringify({
          target: target.id,
          stage: plan.options.stage ?? "scale",
          items: plan.items.map((i) => i.id),
          upcoming: plan.upcoming.map((i) => i.id),
          skipped: plan.skipped.map((s) => ({ id: s.item.id, reason: describeSkip(s.reason) })),
        }, null, 2));
      }
      const bySection = new Map<string, string[]>();
      for (const i of plan.items) bySection.set(i.section, [...(bySection.get(i.section) ?? []), i.id]);
      console.log(pc.bold(`${target.name}: ${plan.items.length} items to audit\n`));
      for (const [section, ids] of bySection) console.log(`  ${section.padEnd(34)} ${pc.dim(String(ids.length).padStart(3))}  ${pc.dim(ids.join(" "))}`);
      const traitSkips = plan.skipped.filter((s) => s.reason.kind === "trait");
      if (traitSkips.length) console.log(pc.dim(`\n${traitSkips.length} skipped because the project does not have the trait they need.`));
      if (plan.upcoming.length) console.log(pc.dim(`${plan.upcoming.length} matter at a later stage and are not scored yet.`));
    });
}
