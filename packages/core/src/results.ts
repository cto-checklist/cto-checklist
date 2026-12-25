import { parseDoc, splitH2, stringifyDoc } from "./frontmatter.js";
import {
  RESULT_REQUIRED_HEADINGS,
  ResultFrontmatterSchema,
  WaiverFrontmatterSchema,
  type ResultFrontmatter,
  type ResultStatus,
  type WaiverFrontmatter,
} from "./schema.js";

export interface AuditResult {
  frontmatter: ResultFrontmatter;
  /** Body sections keyed by heading text. */
  sections: Record<string, string>;
  summary: string;
  file?: string;
}

export interface ParsedResult {
  result: AuditResult | null;
  errors: string[];
  warnings: string[];
}

const RESULT_HEADINGS = [
  "Summary",
  "Evidence",
  "Reason for Failure",
  "Reason for Partial",
  "Recommendations",
  "Notes",
];

/** Parses and validates one audit result file. */
export function parseResult(text: string, file?: string): ParsedResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const doc = parseDoc(text);
  if (Object.keys(doc.data).length === 0) {
    return { result: null, errors: ["no YAML frontmatter found"], warnings };
  }
  // v1 files sometimes used `id` instead of `item_id`.
  if (doc.data.item_id === undefined && typeof doc.data.id === "string") {
    doc.data.item_id = doc.data.id;
    warnings.push("frontmatter uses `id`; it should be `item_id`");
  }
  const fm = ResultFrontmatterSchema.safeParse(doc.data);
  if (!fm.success) {
    for (const i of fm.error.issues) {
      errors.push(`frontmatter ${i.path.map(String).join(".")}: ${i.message}`);
    }
    return { result: null, errors, warnings };
  }
  const sections: Record<string, string> = {};
  for (const part of splitH2(doc.body)) {
    if (part.heading) sections[part.heading] = part.content;
  }
  const lower = new Map(Object.keys(sections).map((k) => [k.toLowerCase(), k]));
  for (const needed of RESULT_REQUIRED_HEADINGS[fm.data.status]) {
    const key = lower.get(needed.toLowerCase());
    if (!key) errors.push(`status "${fm.data.status}" requires a "## ${needed}" section`);
    else if (!sections[key]!.trim()) errors.push(`"## ${needed}" is empty`);
  }
  for (const heading of Object.keys(sections)) {
    if (!RESULT_HEADINGS.some((h) => h.toLowerCase() === heading.toLowerCase())) {
      warnings.push(`unexpected heading "## ${heading}"`);
    }
  }
  if (file) {
    const base = file.split("/").pop()!.replace(/\.md$/, "");
    if (base !== fm.data.item_id) errors.push(`file name should be ${fm.data.item_id}.md`);
  }
  const summaryKey = lower.get("summary");
  const summary = summaryKey ? sections[summaryKey]!.trim() : "";
  return { result: { frontmatter: fm.data, sections, summary, file }, errors, warnings };
}

export interface NewResult {
  item_id: string;
  title: string;
  status: ResultStatus;
  severity: string;
  section: string;
  audited_at: string;
  auditor?: string;
  confidence?: "high" | "medium" | "low";
  checklist_version?: string;
  summary: string;
  evidence?: string;
  reason?: string;
  recommendations?: string;
  notes?: string;
}

/** Renders a result file in the canonical layout. */
export function renderResult(r: NewResult): string {
  const fm: Record<string, unknown> = {
    item_id: r.item_id,
    title: r.title,
    status: r.status,
    severity: r.severity,
    section: r.section,
    audited_at: r.audited_at,
  };
  if (r.auditor) fm.auditor = r.auditor;
  if (r.confidence) fm.confidence = r.confidence;
  if (r.checklist_version) fm.checklist_version = r.checklist_version;
  const parts = [`## Summary\n\n${r.summary.trim()}`];
  if (r.evidence?.trim()) parts.push(`## Evidence\n\n${r.evidence.trim()}`);
  if (r.reason?.trim()) {
    if (r.status === "fail") parts.push(`## Reason for Failure\n\n${r.reason.trim()}`);
    else if (r.status === "partial") parts.push(`## Reason for Partial\n\n${r.reason.trim()}`);
    else parts.push(`## Notes\n\n${r.reason.trim()}`);
  }
  if (r.recommendations?.trim()) parts.push(`## Recommendations\n\n${r.recommendations.trim()}`);
  if (r.notes?.trim() && !(r.reason?.trim() && !["fail", "partial"].includes(r.status))) {
    parts.push(`## Notes\n\n${r.notes.trim()}`);
  }
  return stringifyDoc(fm, parts.join("\n\n"));
}

export interface Waiver {
  frontmatter: WaiverFrontmatter;
  reason: string;
  file?: string;
}

export function parseWaiver(text: string, file?: string): { waiver: Waiver | null; errors: string[] } {
  const doc = parseDoc(text);
  const fm = WaiverFrontmatterSchema.safeParse(doc.data);
  if (!fm.success) {
    return {
      waiver: null,
      errors: fm.error.issues.map((i) => `frontmatter ${i.path.map(String).join(".")}: ${i.message}`),
    };
  }
  const reasonPart = splitH2(doc.body).find((p) => p.heading.toLowerCase() === "reason");
  const errors: string[] = [];
  if (!reasonPart?.content.trim()) errors.push('a waiver needs a "## Reason" section');
  return { waiver: { frontmatter: fm.data, reason: reasonPart?.content.trim() ?? "", file }, errors };
}
