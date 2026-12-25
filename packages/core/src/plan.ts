import type { Catalog, Item, Project, Scope, Stage } from "./schema.js";

export type SkipReason =
  | { kind: "scope" }
  | { kind: "trait"; missing: string[] }
  | { kind: "stage"; stage: Stage }
  | { kind: "section" }
  | { kind: "proposed" };

export interface PlanOptions {
  scope: Scope;
  /** Audit this stage and every stage below it. Defaults to "scale" (everything). */
  stage?: Stage;
  /** When undefined, items are not filtered by trait. */
  traits?: string[];
  sections?: { mode: "all" | "include" | "exclude"; sections: string[] };
  /** Only these item ids (after the filters above). */
  only?: string[];
  /** Leave out items still marked as proposed. */
  stableOnly?: boolean;
}

export interface Plan {
  options: PlanOptions;
  /** Items to audit, in checklist order. */
  items: Item[];
  /** Items that matter at a later stage. Shown as "next", never scored. */
  upcoming: Item[];
  skipped: { item: Item; reason: SkipReason }[];
}

export function planAudit(catalog: Catalog, options: PlanOptions): Plan {
  const stageOrder = (s: Stage) => catalog.stages[s]?.order ?? 99;
  const target = stageOrder(options.stage ?? "scale");
  const traits = options.traits ? new Set(options.traits) : null;
  const only = options.only ? new Set(options.only) : null;
  const sectionOrder = new Map(catalog.sections.map((s) => [s.slug, s.order]));

  const plan: Plan = { options, items: [], upcoming: [], skipped: [] };
  const sorted = [...catalog.items].sort(
    (a, b) =>
      (sectionOrder.get(a.section) ?? 0) - (sectionOrder.get(b.section) ?? 0) ||
      a.id.localeCompare(b.id),
  );

  for (const item of sorted) {
    if (only && !only.has(item.id)) continue;
    if (!item.scope.includes(options.scope)) {
      plan.skipped.push({ item, reason: { kind: "scope" } });
      continue;
    }
    const sel = options.sections;
    if (sel && sel.mode !== "all") {
      const listed = sel.sections.includes(item.section);
      if ((sel.mode === "include" && !listed) || (sel.mode === "exclude" && listed)) {
        plan.skipped.push({ item, reason: { kind: "section" } });
        continue;
      }
    }
    if (options.stableOnly && item.status === "proposed") {
      plan.skipped.push({ item, reason: { kind: "proposed" } });
      continue;
    }
    if (traits) {
      const missing = item.applies_when.filter((t) => !traits.has(t));
      if (missing.length) {
        plan.skipped.push({ item, reason: { kind: "trait", missing } });
        continue;
      }
    }
    if (stageOrder(item.stage) > target) {
      plan.upcoming.push(item);
      continue;
    }
    plan.items.push(item);
  }
  return plan;
}

/** Plan options for a project file from a workspace. */
export function planOptionsForProject(
  project: Project,
  orgStage?: Stage,
): Pick<PlanOptions, "scope" | "stage" | "traits" | "sections"> {
  return {
    scope: "project",
    stage: project.stage ?? orgStage,
    traits: project.traits,
    sections: project.scope
      ? { mode: project.scope.mode, sections: project.scope.sections }
      : undefined,
  };
}

export function describeSkip(reason: SkipReason): string {
  switch (reason.kind) {
    case "scope":
      return "checked at a different level (org or project)";
    case "trait":
      return `does not apply: project is not ${reason.missing.join(", ")}`;
    case "stage":
      return `matters from the ${reason.stage} stage`;
    case "section":
      return "section left out by the project's settings";
    case "proposed":
      return "proposed item, left out by --stable-only";
  }
}
