import { existsSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import {
  CatalogIndex,
  ORG_TARGET,
  findWorkspaceRoot,
  loadBundledCatalog,
  loadChecklist,
  loadWorkspace,
  planAudit,
  planOptionsForProject,
  type Catalog,
  type Plan,
  type PlanOptions,
  type Project,
  type Workspace,
} from "@cto-checklist/core";
import { findChecklistDir } from "./paths.js";

let cached: Catalog | null = null;

/** The checklist: from this repository when run from a checkout, else the bundled copy. */
export function getCatalog(dir?: string): Catalog {
  if (cached && !dir) return cached;
  const found = findChecklistDir(dir);
  if (found) {
    const { catalog, issues } = loadChecklist(found);
    const errors = issues.filter((i) => i.level === "error");
    if (errors.length && process.env.CTO_CHECKLIST_STRICT) {
      throw new Error(`The checklist has ${errors.length} error(s). Run \`cto-checklist lint\`.`);
    }
    cached = catalog;
    return catalog;
  }
  const bundled = loadBundledCatalog();
  if (!bundled) throw new Error("No checklist found. Reinstall cto-checklist, or pass --dir.");
  cached = bundled;
  return bundled;
}

export function getIndex(): CatalogIndex {
  return new CatalogIndex(getCatalog());
}

export function requireWorkspace(start?: string): Workspace {
  const root = findWorkspaceRoot(start ?? process.cwd());
  if (!root) {
    throw new Error(
      "This folder is not an audit workspace (no org.yaml found here or above).\n" +
        "Create one with: cto-checklist init",
    );
  }
  return loadWorkspace(root);
}

export interface Target {
  /** "_org" or the project slug: the folder name under audits/. */
  id: string;
  name: string;
  scope: "org" | "project";
  project?: Project;
  /** Absolute path to the project's code, when it is known and exists. */
  codePath?: string;
}

export function resolveTarget(ws: Workspace, name: string): Target {
  if (name === "org" || name === ORG_TARGET) {
    return { id: ORG_TARGET, name: ws.org.name, scope: "org" };
  }
  const project = ws.projects.get(name);
  if (!project) {
    const known = [...ws.projects.keys()];
    throw new Error(
      `No project "${name}" in this workspace.` +
        (known.length ? ` Known projects: ${known.join(", ")}. Or use "org".` : "") +
        `\nAdd it with: cto-checklist project add ${name}`,
    );
  }
  let codePath: string | undefined;
  if (project.path) {
    const p = isAbsolute(project.path) ? project.path : resolve(ws.root, project.path);
    if (existsSync(p)) codePath = p;
  }
  return { id: name, name: project.name, scope: "project", project, codePath };
}

export interface PlanFlags {
  stage?: string;
  sections?: string;
  items?: string;
  stableOnly?: boolean;
}

export function planFor(ws: Workspace, target: Target, flags: PlanFlags = {}): Plan {
  const catalog = getCatalog();
  const index = new CatalogIndex(catalog);
  const base: PlanOptions =
    target.scope === "project"
      ? planOptionsForProject(target.project!, ws.org.stage)
      : { scope: "org", stage: ws.org.stage };
  const options: PlanOptions = { ...base, stableOnly: flags.stableOnly };
  if (flags.stage) {
    if (!(flags.stage in catalog.stages)) {
      throw new Error(`Unknown stage "${flags.stage}". Use one of: ${Object.keys(catalog.stages).join(", ")}.`);
    }
    options.stage = flags.stage as PlanOptions["stage"];
  }
  if (flags.sections) {
    const slugs = flags.sections.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
      const section = index.section(s);
      if (!section) throw new Error(`Unknown section "${s}". See: cto-checklist list --sections`);
      return section.slug;
    });
    options.sections = { mode: "include", sections: slugs };
  }
  if (flags.items) {
    options.only = flags.items.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean).map((id) => {
      const item = index.resolve(id);
      if (!item) throw new Error(`Unknown item "${id}".`);
      return item.id;
    });
    // Asking for an item by id overrides trait, stage and section filters.
    options.traits = undefined;
    options.stage = "scale";
    options.sections = undefined;
  }
  return planAudit(catalog, options);
}

export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function runDir(ws: Workspace, target: Target, date: string): string {
  return join(ws.root, "audits", target.id, date);
}
