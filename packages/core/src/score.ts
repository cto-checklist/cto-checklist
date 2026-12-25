import { CatalogIndex } from "./catalog.js";
import type { Plan } from "./plan.js";
import type { AuditResult, Waiver } from "./results.js";
import type { Catalog, Item, ResultStatus, Severity, Stage } from "./schema.js";

export type OutcomeStatus = ResultStatus | "unaudited";

export interface ItemOutcome {
  id: string;
  title: string;
  question: string;
  section: string;
  domain: string;
  severity: Severity;
  stage: Stage;
  effort: Item["effort"];
  status: OutcomeStatus;
  summary: string;
  confidence?: string;
  audited_at?: string;
  waiver?: { approved_by: string; review_date?: string; overdue: boolean };
  proposed: boolean;
}

export interface Tally {
  pass: number;
  partial: number;
  fail: number;
  blocked: number;
  waived: number;
  not_applicable: number;
  unaudited: number;
  total: number;
  earned: number;
  possible: number;
  /** 0 to 100, or null when nothing has a verdict yet. */
  score: number | null;
}

export type Grade = "A" | "B" | "C" | "D" | "F";

export interface Scorecard {
  checklist_version: string;
  target: string;
  date: string;
  stage: Stage;
  score: number | null;
  grade: Grade | null;
  /** Why the grade is lower than the score alone would give, if it is. */
  grade_note: string | null;
  /** Share of planned items that have a verdict, 0 to 100. */
  coverage: number;
  /** No critical failure, nothing critical left unchecked, coverage at least 90%. */
  ready: boolean;
  totals: Tally;
  by_severity: Record<Severity, Tally>;
  by_domain: ({ id: string; title: string } & Tally)[];
  by_section: ({ slug: string; title: string; domain: string } & Tally)[];
  critical_failures: ItemOutcome[];
  /** Failing and partial items, most valuable fix first. */
  fixes: ItemOutcome[];
  upcoming: { id: string; title: string; stage: Stage; severity: Severity }[];
  not_applicable_by_profile: number;
  outcomes: ItemOutcome[];
  warnings: string[];
}

const VALUE: Partial<Record<OutcomeStatus, number>> = { pass: 1, partial: 0.5, fail: 0 };
const EFFORT_ORDER = { s: 0, m: 1, l: 2 } as const;

function emptyTally(): Tally {
  return {
    pass: 0, partial: 0, fail: 0, blocked: 0, waived: 0, not_applicable: 0, unaudited: 0,
    total: 0, earned: 0, possible: 0, score: null,
  };
}

function add(t: Tally, status: OutcomeStatus, weight: number): void {
  t[status] += 1;
  t.total += 1;
  const v = VALUE[status];
  if (v !== undefined) {
    t.earned += v * weight;
    t.possible += weight;
  }
}

function finish(t: Tally): Tally {
  t.score = t.possible > 0 ? Math.round((t.earned / t.possible) * 100) : null;
  return t;
}

export function gradeFor(score: number): Grade {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export interface ScoreInput {
  catalog: Catalog;
  plan: Plan;
  results: AuditResult[];
  waivers?: Waiver[];
  target: string;
  date: string;
  /** Used to decide whether a waiver's review date has passed. Defaults to `date`. */
  today?: string;
}

/**
 * Turns a set of audit results into a scorecard.
 *
 * Score: weighted share of passes among items with a verdict. A pass earns the
 * item's full severity weight, a partial earns half, a fail earns nothing.
 * Blocked, waived and not-applicable items are left out of the score and
 * reported separately. A known critical failure caps the grade at C, and three
 * or more cap it at D: a single open door matters more than many tidy rooms.
 */
export function computeScore(input: ScoreInput): Scorecard {
  const { catalog, plan, target, date } = input;
  const index = new CatalogIndex(catalog);
  const today = input.today ?? date;
  const warnings: string[] = [];

  const resultById = new Map<string, AuditResult>();
  for (const r of input.results) {
    const item = index.resolve(r.frontmatter.item_id, r.frontmatter.section);
    if (!item) {
      warnings.push(`${r.frontmatter.item_id}: not in checklist ${catalog.version}, ignored`);
      continue;
    }
    resultById.set(item.id, r);
  }
  const waiverById = new Map<string, Waiver>();
  for (const w of input.waivers ?? []) {
    const applies =
      !w.frontmatter.applies_to || w.frontmatter.applies_to.includes(target) ||
      w.frontmatter.applies_to.includes("*");
    if (!applies) continue;
    const item = index.resolve(w.frontmatter.item_id);
    if (item) waiverById.set(item.id, w);
  }

  const weight = (s: Severity) => catalog.severities[s]?.weight ?? 1;
  const totals = emptyTally();
  const bySeverity: Record<Severity, Tally> = {
    critical: emptyTally(), recommended: emptyTally(), optional: emptyTally(),
  };
  const byDomain = new Map<string, Tally>();
  const bySection = new Map<string, Tally>();
  const outcomes: ItemOutcome[] = [];
  const planned = new Set(plan.items.map((i) => i.id));

  for (const id of resultById.keys()) {
    if (!planned.has(id)) {
      warnings.push(`${id}: has a result but is outside this audit's plan, not scored`);
    }
  }

  for (const item of plan.items) {
    const result = resultById.get(item.id);
    const waiver = waiverById.get(item.id);
    let status: OutcomeStatus = result?.frontmatter.status ?? "unaudited";
    let summary = result?.summary ?? "";
    let waiverInfo: ItemOutcome["waiver"];
    if (waiver) {
      status = waiver.frontmatter.status;
      summary = waiver.reason.split("\n\n")[0] ?? "";
      const review = waiver.frontmatter.review_date;
      const overdue = review !== undefined && review < today;
      waiverInfo = { approved_by: waiver.frontmatter.approved_by, review_date: review, overdue };
      if (overdue) warnings.push(`${item.id}: waiver was due for review on ${review}`);
    }
    const outcome: ItemOutcome = {
      id: item.id,
      title: item.title,
      question: item.question,
      section: item.section,
      domain: item.domain,
      severity: item.severity,
      stage: item.stage,
      effort: item.effort,
      status,
      summary,
      confidence: result?.frontmatter.confidence,
      audited_at: result?.frontmatter.audited_at,
      waiver: waiverInfo,
      proposed: item.status === "proposed",
    };
    outcomes.push(outcome);
    const w = weight(item.severity);
    add(totals, status, w);
    add(bySeverity[item.severity], status, w);
    if (!byDomain.has(item.domain)) byDomain.set(item.domain, emptyTally());
    add(byDomain.get(item.domain)!, status, w);
    if (!bySection.has(item.section)) bySection.set(item.section, emptyTally());
    add(bySection.get(item.section)!, status, w);
  }

  finish(totals);
  for (const t of Object.values(bySeverity)) finish(t);

  const criticalFailures = outcomes.filter((o) => o.severity === "critical" && o.status === "fail");
  const criticalOpen = outcomes.filter(
    (o) => o.severity === "critical" && (o.status === "unaudited" || o.status === "blocked"),
  );
  const decided = totals.total - totals.unaudited - totals.blocked;
  const coverage = totals.total ? Math.round((decided / totals.total) * 100) : 0;

  let grade: Grade | null = totals.score === null ? null : gradeFor(totals.score);
  let gradeNote: string | null = null;
  if (grade !== null) {
    const order: Grade[] = ["A", "B", "C", "D", "F"];
    const cap: Grade | null =
      criticalFailures.length >= 3 ? "D" : criticalFailures.length >= 1 ? "C" : null;
    if (cap && order.indexOf(grade) < order.indexOf(cap)) {
      const n = criticalFailures.length;
      gradeNote = `Capped at ${cap}: ${n} critical item${n === 1 ? "" : "s"} failing.`;
      grade = cap;
    }
  }

  const fixes = outcomes
    .filter((o) => o.status === "fail" || o.status === "partial")
    .sort(
      (a, b) =>
        weight(b.severity) - weight(a.severity) ||
        (a.status === b.status ? 0 : a.status === "fail" ? -1 : 1) ||
        EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort] ||
        a.id.localeCompare(b.id),
    );

  return {
    checklist_version: catalog.version,
    target,
    date,
    stage: plan.options.stage ?? "scale",
    score: totals.score,
    grade,
    grade_note: gradeNote,
    coverage,
    ready: criticalFailures.length === 0 && criticalOpen.length === 0 && coverage >= 90,
    totals,
    by_severity: bySeverity,
    by_domain: catalog.domains
      .filter((d) => byDomain.has(d.id))
      .map((d) => ({ id: d.id, title: d.title, ...finish(byDomain.get(d.id)!) })),
    by_section: catalog.sections
      .filter((s) => bySection.has(s.slug))
      .map((s) => ({ slug: s.slug, title: s.title, domain: s.domain, ...finish(bySection.get(s.slug)!) })),
    critical_failures: criticalFailures,
    fixes,
    upcoming: plan.upcoming.map((i) => ({ id: i.id, title: i.title, stage: i.stage, severity: i.severity })),
    not_applicable_by_profile: plan.skipped.filter((s) => s.reason.kind === "trait").length,
    outcomes,
    warnings,
  };
}

export interface ScoreDiff {
  from: { date: string; score: number | null; grade: Grade | null };
  to: { date: string; score: number | null; grade: Grade | null };
  improved: { id: string; title: string; from: OutcomeStatus; to: OutcomeStatus }[];
  regressed: { id: string; title: string; from: OutcomeStatus; to: OutcomeStatus }[];
  newly_audited: { id: string; title: string; to: OutcomeStatus }[];
}

const RANK: Record<OutcomeStatus, number | null> = {
  pass: 3, partial: 2, fail: 1, blocked: null, waived: null, not_applicable: null, unaudited: null,
};

export function diffScorecards(a: Scorecard, b: Scorecard): ScoreDiff {
  const before = new Map(a.outcomes.map((o) => [o.id, o]));
  const diff: ScoreDiff = {
    from: { date: a.date, score: a.score, grade: a.grade },
    to: { date: b.date, score: b.score, grade: b.grade },
    improved: [], regressed: [], newly_audited: [],
  };
  for (const o of b.outcomes) {
    const prev = before.get(o.id);
    if (!prev || prev.status === o.status) continue;
    const ra = RANK[prev.status];
    const rb = RANK[o.status];
    if (prev.status === "unaudited") diff.newly_audited.push({ id: o.id, title: o.title, to: o.status });
    else if (ra !== null && rb !== null) {
      (rb > ra ? diff.improved : diff.regressed).push({ id: o.id, title: o.title, from: prev.status, to: o.status });
    } else if (ra !== null && rb === null && o.status !== "waived" && o.status !== "not_applicable") {
      diff.regressed.push({ id: o.id, title: o.title, from: prev.status, to: o.status });
    } else if (ra === 1 && (o.status === "waived" || o.status === "not_applicable")) {
      diff.improved.push({ id: o.id, title: o.title, from: prev.status, to: o.status });
    }
  }
  return diff;
}
