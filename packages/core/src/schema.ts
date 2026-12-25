import { z } from "zod";

export const SEVERITIES = ["critical", "recommended", "optional"] as const;
export const STAGES = ["foundation", "growth", "scale"] as const;
export const SCOPES = ["org", "project"] as const;
export const AUTOMATION = ["auto", "assisted", "manual"] as const;
export const EVIDENCE_SOURCES = [
  "repo", // files in the codebase
  "ci", // CI configuration and run history
  "github", // GitHub (or other forge) settings and API
  "runtime", // run the app, tests or tools locally
  "http", // probe a deployed URL
  "dns", // DNS lookups
  "cloud", // cloud provider console or API
  "saas", // a third-party tool's dashboard or API (Sentry, Cloudflare, ...)
  "human", // only a person can answer
] as const;
export const EFFORTS = ["s", "m", "l"] as const;
export const ORIGINS = ["rodric", "expanded", "added", "proposed"] as const;
export const ITEM_STATUSES = ["stable", "proposed"] as const;

export const RESULT_STATUSES = [
  "pass",
  "partial",
  "fail",
  "blocked",
  "waived",
  "not_applicable",
] as const;

export const ITEM_ID = /^[A-Z][A-Z0-9]{1,7}-\d{3}$/;
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type Severity = (typeof SEVERITIES)[number];
export type Stage = (typeof STAGES)[number];
export type Scope = (typeof SCOPES)[number];
export type ResultStatus = (typeof RESULT_STATUSES)[number];

const scopeList = z
  .union([z.enum(SCOPES), z.array(z.enum(SCOPES)).min(1)])
  .transform((v) => (Array.isArray(v) ? v : [v]));

export const ManifestSchema = z.object({
  name: z.string(),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  license: z.string(),
  homepage: z.string().url(),
  severities: z.record(
    z.enum(SEVERITIES),
    z.object({ label: z.string(), weight: z.number().positive(), description: z.string() }),
  ),
  stages: z.record(
    z.enum(STAGES),
    z.object({ label: z.string(), order: z.number().int(), description: z.string() }),
  ),
  scopes: z.record(z.enum(SCOPES), z.string()),
  traits: z.record(z.string().regex(SLUG), z.string()),
  domains: z
    .array(
      z.object({
        id: z.string().regex(SLUG),
        title: z.string(),
        summary: z.string(),
        sections: z.array(z.string().regex(SLUG)).min(1),
      }),
    )
    .min(1),
});
export type Manifest = z.infer<typeof ManifestSchema>;

export const SectionSchema = z.object({
  slug: z.string().regex(SLUG),
  title: z.string().min(3),
  prefix: z.string().regex(/^[A-Z][A-Z0-9]{1,7}$/),
  summary: z.string().min(10),
  goal: z.string().min(20),
  default_scope: scopeList,
  legacy_id: z.string().optional(),
  before_you_start: z.array(z.string()).default([]),
  origin: z.enum(ORIGINS),
});
export type SectionMeta = z.infer<typeof SectionSchema>;

export const ItemFrontmatterSchema = z
  .object({
    id: z.string().regex(ITEM_ID),
    title: z.string().min(5).max(90),
    question: z.string().min(10).max(160),
    summary: z.string().min(20).max(320),
    severity: z.enum(SEVERITIES),
    severity_note: z.string().optional(),
    stage: z.enum(STAGES),
    scope: scopeList,
    applies_when: z.array(z.string().regex(SLUG)).default([]),
    automation: z.enum(AUTOMATION),
    evidence: z.array(z.enum(EVIDENCE_SOURCES)).min(1),
    effort: z.enum(EFFORTS),
    group: z.string().optional(),
    related: z.array(z.string().regex(ITEM_ID)).default([]),
    origin: z.enum(ORIGINS),
    source: z.string().optional(),
    status: z.enum(ITEM_STATUSES).default("stable"),
    legacy_ids: z.array(z.string()).default([]),
  })
  .strict();
export type ItemFrontmatter = z.infer<typeof ItemFrontmatterSchema>;

/** Body headings of an item file, in the order they must appear. */
export const ITEM_HEADINGS = [
  { key: "why", heading: "Why it matters", required: true },
  { key: "good", heading: "What good looks like", required: true },
  { key: "verify", heading: "How to verify", required: true },
  { key: "evidence", heading: "Evidence to capture", required: false },
  { key: "verdict", heading: "Verdict", required: true },
  { key: "fix", heading: "How to fix", required: true },
  { key: "exceptions", heading: "Exceptions", required: false },
  { key: "ask", heading: "Ask the human", required: false },
  { key: "references", heading: "References", required: false },
] as const;
export type ItemBodyKey = (typeof ITEM_HEADINGS)[number]["key"];
export type ItemBody = { [K in ItemBodyKey]?: string };

export interface Item extends ItemFrontmatter {
  section: string;
  domain: string;
  body: ItemBody;
}

export interface Section extends SectionMeta {
  domain: string;
  order: number;
  items: string[];
}

export interface Catalog {
  name: string;
  version: string;
  license: string;
  homepage: string;
  severities: Manifest["severities"];
  stages: Manifest["stages"];
  scopes: Manifest["scopes"];
  traits: Manifest["traits"];
  domains: { id: string; title: string; summary: string; sections: string[] }[];
  sections: Section[];
  items: Item[];
}

// ---------------------------------------------------------------------------
// Workspace files (the customer's own repository)
// ---------------------------------------------------------------------------

export const OrgSchema = z
  .object({
    name: z.string(),
    slug: z.string().regex(SLUG),
    stage: z.enum(STAGES).optional(),
  })
  .passthrough();
export type Org = z.infer<typeof OrgSchema>;

export const ProjectSchema = z
  .object({
    name: z.string(),
    repo: z.string().optional(),
    path: z.string().optional(),
    stage: z.enum(STAGES).optional(),
    /** When absent, no item is filtered out by trait; the auditor decides. */
    traits: z.array(z.string().regex(SLUG)).optional(),
    urls: z.record(z.string(), z.string().nullable()).optional(),
    scope: z
      .object({
        mode: z.enum(["all", "include", "exclude"]).default("all"),
        sections: z.array(z.string()).default([]),
      })
      .optional(),
  })
  .passthrough();
export type Project = z.infer<typeof ProjectSchema>;

const dateString = z.preprocess(
  (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
);

const resultStatus = z.preprocess((v) => {
  if (typeof v !== "string") return v;
  const s = v.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (s === "n/a" || s === "na") return "not_applicable";
  return s;
}, z.enum(RESULT_STATUSES));

export const ResultFrontmatterSchema = z
  .object({
    item_id: z.string().regex(ITEM_ID),
    title: z.string().optional(),
    status: resultStatus,
    severity: z.preprocess(
      (v) => (typeof v === "string" ? v.toLowerCase() : v),
      z.enum(SEVERITIES).optional(),
    ),
    section: z.string().optional(),
    audited_at: dateString,
    auditor: z.string().optional(),
    confidence: z.enum(["high", "medium", "low"]).optional(),
    checklist_version: z.string().optional(),
  })
  .passthrough();
export type ResultFrontmatter = z.infer<typeof ResultFrontmatterSchema>;

export const WaiverFrontmatterSchema = z
  .object({
    item_id: z.string().regex(ITEM_ID),
    title: z.string().optional(),
    status: z.preprocess(
      (v) => (typeof v === "string" ? v.toLowerCase().replace(/[\s-]+/g, "_") : v),
      z.enum(["waived", "not_applicable"]).default("waived"),
    ),
    /** Project slugs, or omitted for every project and the org. */
    applies_to: z.array(z.string()).optional(),
    approved_by: z.string(),
    approved_at: dateString,
    review_date: dateString.optional(),
  })
  .passthrough();
export type WaiverFrontmatter = z.infer<typeof WaiverFrontmatterSchema>;

/** Headings a result file must contain for each status. */
export const RESULT_REQUIRED_HEADINGS: Record<ResultStatus, string[]> = {
  pass: ["Summary", "Evidence"],
  partial: ["Summary", "Evidence", "Reason for Partial"],
  fail: ["Summary", "Evidence", "Reason for Failure"],
  blocked: ["Summary"],
  waived: ["Summary"],
  not_applicable: ["Summary"],
};
