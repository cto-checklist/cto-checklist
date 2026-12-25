import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import YAML from "yaml";
import { parseResult, parseWaiver, type AuditResult, type Waiver } from "./results.js";
import { OrgSchema, ProjectSchema, type Org, type Project } from "./schema.js";

/** Folder name used for organisation-level audits. */
export const ORG_TARGET = "_org";
const DATE_DIR = /^\d{4}-\d{2}-\d{2}(?:[-_.][\w-]+)?$/;

export interface Workspace {
  root: string;
  org: Org;
  projects: Map<string, Project>;
  waivers: Waiver[];
  problems: string[];
}

/** Walks up from `start` until it finds a folder containing org.yaml. */
export function findWorkspaceRoot(start: string = process.cwd()): string | null {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, "org.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function loadWorkspace(root: string): Workspace {
  const problems: string[] = [];
  const orgParsed = OrgSchema.safeParse(YAML.parse(readFileSync(join(root, "org.yaml"), "utf8")));
  if (!orgParsed.success) {
    throw new Error(
      `org.yaml is invalid: ${orgParsed.error.issues.map((i) => `${i.path.map(String).join(".")} ${i.message}`).join("; ")}`,
    );
  }
  const projects = new Map<string, Project>();
  const projectsDir = join(root, "projects");
  if (existsSync(projectsDir)) {
    for (const f of readdirSync(projectsDir).sort()) {
      if (!/\.ya?ml$/.test(f)) continue;
      const parsed = ProjectSchema.safeParse(YAML.parse(readFileSync(join(projectsDir, f), "utf8")));
      if (parsed.success) projects.set(f.replace(/\.ya?ml$/, ""), parsed.data);
      else problems.push(`projects/${f}: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
    }
  }
  const waivers: Waiver[] = [];
  const waiversDir = join(root, "waivers");
  if (existsSync(waiversDir)) {
    for (const f of walkMarkdown(waiversDir)) {
      const { waiver, errors } = parseWaiver(readFileSync(f, "utf8"), f);
      if (waiver) waivers.push(waiver);
      for (const e of errors) problems.push(`${f.slice(root.length + 1)}: ${e}`);
    }
  }
  return { root, org: orgParsed.data, projects, waivers, problems };
}

function walkMarkdown(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkMarkdown(full));
    else if (name.endsWith(".md") && name.toLowerCase() !== "readme.md") out.push(full);
  }
  return out;
}

/** Audit targets that have at least one run, e.g. ["_org", "api", "web"]. */
export function listTargets(root: string): string[] {
  const dir = join(root, "audits");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort();
}

/** Run folders for a target, oldest first. */
export function listRuns(root: string, target: string): string[] {
  const dir = join(root, "audits", target);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => DATE_DIR.test(n) && statSync(join(dir, n)).isDirectory())
    .sort();
}

export interface RunManifest {
  checklist_version?: string;
  started_at?: string;
  finished_at?: string;
  auditor?: string;
  stage?: string;
  [key: string]: unknown;
}

export interface Run {
  target: string;
  date: string;
  dir: string;
  manifest: RunManifest;
  results: AuditResult[];
  problems: { file: string; errors: string[]; warnings: string[] }[];
}

export function loadRun(root: string, target: string, date: string): Run {
  const dir = join(root, "audits", target, date);
  const run: Run = { target, date, dir, manifest: {}, results: [], problems: [] };
  if (!existsSync(dir)) return run;
  const manifestFile = join(dir, "audit.yaml");
  if (existsSync(manifestFile)) {
    run.manifest = (YAML.parse(readFileSync(manifestFile, "utf8")) as RunManifest) ?? {};
  }
  for (const name of readdirSync(dir).sort()) {
    if (!/^[A-Z][A-Z0-9]*-\d{3}\.md$/.test(name)) continue;
    const file = join(dir, name);
    const parsed = parseResult(readFileSync(file, "utf8"), file);
    if (parsed.result) run.results.push(parsed.result);
    if (parsed.errors.length || parsed.warnings.length) {
      run.problems.push({ file: name, errors: parsed.errors, warnings: parsed.warnings });
    }
  }
  return run;
}

export function latestRun(root: string, target: string): Run | null {
  const runs = listRuns(root, target);
  const last = runs[runs.length - 1];
  return last ? loadRun(root, target, last) : null;
}
