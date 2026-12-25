import { resolve } from "node:path";
import {
  CatalogIndex,
  ITEM_HEADINGS,
  loadChecklist,
  renderItemMarkdown,
  safeMarkdown,
  type Catalog,
  type Item,
  type Section,
} from "@cto-checklist/core";

const dir = process.env.CTO_CHECKLIST_DIR ?? resolve(process.cwd(), "../../checklist");
const loaded = loadChecklist(dir);
const errors = loaded.issues.filter((i) => i.level === "error");
if (errors.length) {
  throw new Error(
    `The checklist has ${errors.length} error(s). Run "pnpm lint:checklist". First: ${errors[0]!.message}`,
  );
}

export const catalog: Catalog = loaded.catalog;
export const index = new CatalogIndex(catalog);
export const items: Item[] = catalog.items;
export const sections: Section[] = catalog.sections;
export const domains = catalog.domains;

export const counts = {
  items: items.length,
  sections: sections.length,
  domains: domains.length,
  critical: items.filter((i) => i.severity === "critical").length,
  auto: items.filter((i) => i.automation === "auto").length,
};

export const SEVERITY_LABEL = { critical: "Critical", recommended: "Recommended", optional: "Optional" } as const;
export const STAGE_LABEL = { foundation: "Foundation", growth: "Growth", scale: "Scale" } as const;
export const AUTOMATION_LABEL = {
  auto: "An agent can check this alone",
  assisted: "An agent checks, a person confirms",
  manual: "A person has to answer",
} as const;
export const AUTOMATION_SHORT = { auto: "Automatic", assisted: "Assisted", manual: "Manual" } as const;
export const EFFORT_LABEL = { s: "Under a day", m: "A few days", l: "A project" } as const;

export function itemUrl(id: string): string {
  return `/checklist/${id.toLowerCase()}/`;
}
export function sectionUrl(slug: string): string {
  return `/checklist/${slug}/`;
}
export function sectionOf(item: Item): Section {
  return index.section(item.section)!;
}
export function domainOf(slug: string) {
  return domains.find((d) => d.sections.includes(slug))!;
}
export function itemsIn(slug: string): Item[] {
  return index.itemsIn(slug);
}

export function md(text: string | undefined): string {
  return text ? safeMarkdown(text) : "";
}

export function itemBodyParts(item: Item): { key: string; heading: string; html: string }[] {
  return ITEM_HEADINGS.filter((h) => item.body[h.key]).map((h) => ({
    key: h.key,
    heading: h.heading,
    html: md(item.body[h.key]),
  }));
}

/** The text a person pastes into any coding agent to run one check. */
export function agentPrompt(item: Item): string {
  return [
    "Audit this repository against the check below, from The Ultimate CTO Checklist.",
    "Do the steps under \"How to verify\". Do not change any code.",
    "Then give a verdict (pass, partial or fail) using the rules under \"Verdict\", with the evidence you found.",
    "If you cannot check something, say what you would need. Do not guess.",
    "",
    renderItemMarkdown(item),
  ].join("\n");
}

export function neighbours(item: Item): { prev?: Item; next?: Item } {
  const i = items.findIndex((x) => x.id === item.id);
  return { prev: items[i - 1], next: items[i + 1] };
}
