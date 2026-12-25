import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Command } from "commander";
import pc from "picocolors";
import { getCatalog, requireWorkspace, resolveTarget, runDir } from "../context.js";
import { pickRun } from "./results.js";

/** Where the Agent Skills live: next to the built CLI, or at the root of a checkout. */
function skillsSource(): string | null {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, "skills");
    if (existsSync(join(candidate, "cto-audit", "SKILL.md"))) return candidate;
    dir = dirname(dir);
  }
  return null;
}

/** Folders each agent reads skills from. `.agents/skills` is the shared convention. */
const SKILL_HOMES: Record<string, { project: string; user: string }> = {
  agents: { project: ".agents/skills", user: ".agents/skills" },
  claude: { project: ".claude/skills", user: ".claude/skills" },
  codex: { project: ".codex/skills", user: ".codex/skills" },
  gemini: { project: ".gemini/skills", user: ".gemini/skills" },
  opencode: { project: ".opencode/skills", user: ".config/opencode/skills" },
};

export function registerExtras(program: Command): void {
  const skills = program.command("skills").description("Install the audit skills into a coding agent");

  skills
    .command("install")
    .description("Copy the cto-audit, cto-fix and cto-brief skills where your agent looks for them")
    .option("--agent <name>", `which agent: ${Object.keys(SKILL_HOMES).join(", ")} or all`, "agents")
    .option("--global", "install for your user account, not just this folder")
    .option("--dir <path>", "install into this exact folder instead")
    .action((o: { agent: string; global?: boolean; dir?: string }) => {
      const source = skillsSource();
      if (!source) throw new Error("The skills folder is missing from this install.");
      const names = o.agent === "all" ? Object.keys(SKILL_HOMES) : [o.agent];
      const targets: string[] = [];
      if (o.dir) targets.push(resolve(o.dir));
      else {
        for (const name of names) {
          const home = SKILL_HOMES[name];
          if (!home) throw new Error(`Unknown agent "${name}". Use one of: ${Object.keys(SKILL_HOMES).join(", ")}, all.`);
          targets.push(o.global ? join(homedir(), home.user) : resolve(home.project));
        }
      }
      const skillNames = readdirSync(source, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
      for (const target of targets) {
        mkdirSync(target, { recursive: true });
        for (const skill of skillNames) cpSync(join(source, skill), join(target, skill), { recursive: true });
        console.log(`${pc.green("✓")} ${skillNames.join(", ")} → ${target}`);
      }
      console.log(`\nStart your agent and ask it to "run a CTO audit".`);
    });

  program
    .command("push <target>")
    .description("Send one audit's results to CTO Checklist Cloud (results only, never your code)")
    .option("--date <date>", "which audit (default: the latest)")
    .option("--url <url>", "cloud address (or set CTO_CLOUD_URL)")
    .option("--token <token>", "API token (or set CTO_CLOUD_TOKEN; safer than a flag)")
    .option("--dry-run", "show what would be sent, then stop")
    .action(async (name: string, o: { date?: string; url?: string; token?: string; dryRun?: boolean }) => {
      const ws = requireWorkspace();
      const target = resolveTarget(ws, name);
      const date = pickRun(ws, target, o.date);
      const dir = runDir(ws, target, date);
      const results = readdirSync(dir)
        .filter((f) => /^[A-Z][A-Z0-9]{1,7}-\d{3}\.md$/.test(f))
        .sort()
        .map((f) => ({ item_id: f.replace(/\.md$/, ""), markdown: readFileSync(join(dir, f), "utf8") }));
      if (!results.length) throw new Error(`The audit of ${target.id} dated ${date} has no result files.`);

      const waiversDir = join(ws.root, "waivers");
      const waivers = existsSync(waiversDir)
        ? readdirSync(waiversDir)
            .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
            .map((f) => ({ item_id: f.replace(/\.md$/, ""), markdown: readFileSync(join(waiversDir, f), "utf8") }))
        : [];
      const manifestFile = join(dir, "audit.yaml");
      const YAML = (await import("yaml")).default;
      const manifest = existsSync(manifestFile) ? (YAML.parse(readFileSync(manifestFile, "utf8")) as Record<string, unknown>) : null;
      const stage = (manifest?.stage as string | undefined) ?? target.project?.stage ?? ws.org.stage ?? "scale";
      const body = {
        target: target.id,
        target_name: target.name,
        date,
        checklist_version: getCatalog().version,
        context: { stage, traits: target.project?.traits ?? null },
        manifest,
        results,
        waivers,
      };
      const bytes = Buffer.byteLength(JSON.stringify(body));
      console.log(`${target.name}, ${date}: ${results.length} results, ${waivers.length} waivers, ${(bytes / 1024).toFixed(0)} KB. No source code is included.`);
      if (o.dryRun) return;

      const url = (o.url ?? process.env.CTO_CLOUD_URL ?? "").replace(/\/$/, "");
      const token = o.token ?? process.env.CTO_CLOUD_TOKEN;
      if (!url) throw new Error("No cloud address. Set CTO_CLOUD_URL or pass --url.");
      if (!token) throw new Error("No API token. Create one in the cloud settings, then set CTO_CLOUD_TOKEN.");
      if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
        throw new Error("The cloud address must use https.");
      }
      const res = await fetch(`${url}/api/v1/runs`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* not JSON */ }
      if (!res.ok) {
        const detail = Array.isArray(json.errors)
          ? "\n" + (json.errors as unknown[]).slice(0, 20).map((e) => `  ${typeof e === "string" ? e : JSON.stringify(e)}`).join("\n")
          : "";
        throw new Error(`The cloud refused the push (${res.status}): ${String(json.error ?? json.message ?? text.slice(0, 200))}${detail}`);
      }
      console.log(`${pc.green("✓")} Pushed. Score ${String(json.score ?? "–")}, grade ${String(json.grade ?? "–")}`);
      if (json.url) console.log(String(json.url));
      for (const w of (json.warnings as string[] | undefined) ?? []) console.log(pc.yellow(`  ${w}`));
    });
}
