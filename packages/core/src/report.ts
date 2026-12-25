import { CatalogIndex } from "./catalog.js";
import { escapeHtml as e, safeMarkdown } from "./markdown.js";
import type { AuditResult } from "./results.js";
import type { Catalog } from "./schema.js";
import type { ItemOutcome, OutcomeStatus, Scorecard, ScoreDiff, Tally } from "./score.js";

export const STATUS_LABEL: Record<OutcomeStatus, string> = {
  pass: "Pass",
  partial: "Partial",
  fail: "Fail",
  blocked: "Blocked",
  waived: "Waived",
  not_applicable: "Not applicable",
  unaudited: "Not checked",
};

const EFFORT_LABEL = { s: "under a day", m: "a few days", l: "a project" } as const;
const STATUS_ORDER: OutcomeStatus[] = [
  "fail", "partial", "blocked", "unaudited", "pass", "waived", "not_applicable",
];

export interface ReportInput {
  catalog: Catalog;
  scorecard: Scorecard;
  results: AuditResult[];
  targetName: string;
  orgName?: string;
  diff?: ScoreDiff | null;
  /** Base URL for item pages, e.g. https://www.cto-checklist.com/checklist */
  itemBaseUrl?: string;
}

function headline(s: Scorecard): string {
  if (s.score === null) return "Nothing has been checked yet.";
  const fails = s.critical_failures.length;
  if (fails > 0) {
    return `${fails} critical item${fails === 1 ? " is" : "s are"} failing. Fix ${fails === 1 ? "it" : "those"} first.`;
  }
  if (s.coverage < 90) {
    return `No critical failures found so far, but only ${s.coverage}% of the items have a verdict.`;
  }
  if (s.ready) return "No critical failures. Every critical item has been checked.";
  return "No critical failures found. Some critical items still need checking.";
}

function bar(t: Tally): string {
  const segs: [OutcomeStatus, number][] = [
    ["pass", t.pass], ["partial", t.partial], ["fail", t.fail], ["blocked", t.blocked],
    ["unaudited", t.unaudited], ["waived", t.waived + t.not_applicable],
  ];
  const total = t.total || 1;
  return `<div class="bar" role="img" aria-label="${e(tallyText(t))}">${segs
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `<span class="seg s-${s}" style="flex:${n / total}"></span>`)
    .join("")}</div>`;
}

function tallyText(t: Tally): string {
  const parts: string[] = [];
  if (t.pass) parts.push(`${t.pass} pass`);
  if (t.partial) parts.push(`${t.partial} partial`);
  if (t.fail) parts.push(`${t.fail} fail`);
  if (t.blocked) parts.push(`${t.blocked} blocked`);
  if (t.unaudited) parts.push(`${t.unaudited} not checked`);
  if (t.waived) parts.push(`${t.waived} waived`);
  if (t.not_applicable) parts.push(`${t.not_applicable} not applicable`);
  return parts.join(", ") || "no items";
}

function pill(status: OutcomeStatus): string {
  return `<span class="pill s-${status}">${STATUS_LABEL[status]}</span>`;
}

function itemLink(id: string, base?: string): string {
  if (!base) return `<span class="id">${e(id)}</span>`;
  return `<a class="id" href="${e(base)}/${e(id.toLowerCase())}/">${e(id)}</a>`;
}

function fixRow(o: ItemOutcome, base?: string): string {
  return `<li class="fix">
  <div class="fix-head">${pill(o.status)}<span class="sev sev-${o.severity}">${o.severity}</span>${itemLink(o.id, base)}<span class="effort">fix: ${EFFORT_LABEL[o.effort]}</span></div>
  <div class="fix-title">${e(o.title)}</div>
  ${o.summary ? `<div class="fix-sum">${e(o.summary)}</div>` : ""}
</li>`;
}

function resultBody(r: AuditResult | undefined): string {
  if (!r) return "";
  const order = ["Evidence", "Reason for Failure", "Reason for Partial", "Recommendations", "Notes"];
  const lower = new Map(Object.entries(r.sections).map(([k, v]) => [k.toLowerCase(), v]));
  return order
    .map((h) => {
      const text = lower.get(h.toLowerCase());
      return text ? `<h5>${h}</h5><div class="md">${safeMarkdown(text)}</div>` : "";
    })
    .join("");
}

/** A complete, standalone HTML report. No scripts, no external requests. */
export function renderReportHtml(input: ReportInput): string {
  const { catalog, scorecard: s, targetName, diff } = input;
  const index = new CatalogIndex(catalog);
  const base = input.itemBaseUrl;
  const resultById = new Map<string, AuditResult>();
  for (const r of input.results) {
    const item = index.resolve(r.frontmatter.item_id, r.frontmatter.section);
    if (item) resultById.set(item.id, r);
  }
  const stageLabel = catalog.stages[s.stage]?.label ?? s.stage;
  const title = `${targetName}: CTO Checklist audit, ${s.date}`;

  const domains = s.by_domain
    .map(
      (d) => `<tr>
  <th scope="row">${e(d.title)}</th>
  <td class="num">${d.score === null ? "–" : d.score}</td>
  <td class="bar-cell">${bar(d)}</td>
  <td class="tally">${e(tallyText(d))}</td>
</tr>`,
    )
    .join("\n");

  const sections = s.by_section
    .map((sec) => {
      const outcomes = s.outcomes
        .filter((o) => o.section === sec.slug)
        .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.id.localeCompare(b.id));
      const open = sec.fail > 0 ? " open" : "";
      const rows = outcomes
        .map((o) => {
          const body = resultBody(resultById.get(o.id));
          const waiver = o.waiver
            ? `<div class="waiver">Waived by ${e(o.waiver.approved_by)}${o.waiver.review_date ? `, review ${e(o.waiver.review_date)}${o.waiver.overdue ? " (overdue)" : ""}` : ""}</div>`
            : "";
          const head = `<span class="row-head">${pill(o.status)}${itemLink(o.id, base)}<span class="row-title">${e(o.title)}</span><span class="sev sev-${o.severity}">${o.severity}</span></span>`;
          const sum = o.summary ? `<div class="row-sum">${e(o.summary)}</div>` : "";
          return body
            ? `<li class="row"><details><summary>${head}</summary>${sum}${waiver}<div class="detail">${body}</div></details></li>`
            : `<li class="row"><div class="row-static">${head}</div>${sum}${waiver}</li>`;
        })
        .join("\n");
      return `<details class="section"${open}>
<summary><span class="sec-title">${e(sec.title)}</span><span class="sec-score">${sec.score === null ? "–" : sec.score}</span><span class="sec-bar">${bar(sec)}</span></summary>
<ul class="rows">${rows}</ul>
</details>`;
    })
    .join("\n");

  const critical = s.critical_failures.length
    ? `<section class="block critical">
<h2>Critical failures <span class="count">${s.critical_failures.length}</span></h2>
<p class="lede">Each of these can cause an outage, a breach, data loss or lost revenue.</p>
<ul class="fixes">${s.critical_failures.map((o) => fixRow(o, base)).join("\n")}</ul>
</section>`
    : "";

  const rest = s.fixes.filter((o) => !(o.severity === "critical" && o.status === "fail"));
  const fixes = rest.length
    ? `<section class="block">
<h2>Fix next <span class="count">${rest.length}</span></h2>
<p class="lede">Ordered by how much each one matters, then by how little work it takes.</p>
<ul class="fixes">${rest.slice(0, 12).map((o) => fixRow(o, base)).join("\n")}</ul>
${rest.length > 12 ? `<p class="more">And ${rest.length - 12} more in the full results below.</p>` : ""}
</section>`
    : "";

  const change = diff
    ? `<section class="block">
<h2>Since ${e(diff.from.date)}</h2>
<p class="lede">Score ${diff.from.score ?? "–"} → <strong>${diff.to.score ?? "–"}</strong>. ${diff.improved.length} improved, ${diff.regressed.length} got worse, ${diff.newly_audited.length} checked for the first time.</p>
${diff.regressed.length ? `<h3>Got worse</h3><ul class="plain">${diff.regressed.map((d) => `<li>${itemLink(d.id, base)} ${e(d.title)} <span class="muted">${STATUS_LABEL[d.from]} → ${STATUS_LABEL[d.to]}</span></li>`).join("")}</ul>` : ""}
${diff.improved.length ? `<h3>Improved</h3><ul class="plain">${diff.improved.map((d) => `<li>${itemLink(d.id, base)} ${e(d.title)} <span class="muted">${STATUS_LABEL[d.from]} → ${STATUS_LABEL[d.to]}</span></li>`).join("")}</ul>` : ""}
</section>`
    : "";

  const upcoming = s.upcoming.length
    ? `<section class="block">
<h2>Not yet, but soon <span class="count">${s.upcoming.length}</span></h2>
<p class="lede">These start to matter at the next stage. They are not part of this score.</p>
<ul class="plain two-col">${s.upcoming.map((u) => `<li>${itemLink(u.id, base)} ${e(u.title)} <span class="muted">${e(catalog.stages[u.stage]?.label ?? u.stage)}</span></li>`).join("")}</ul>
</section>`
    : "";

  const warnings = s.warnings.length
    ? `<section class="block"><h2>Notes on this report</h2><ul class="plain">${s.warnings.map((w) => `<li>${e(w)}</li>`).join("")}</ul></section>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${e(title)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<main>
<header class="top">
  <div class="brand">The Ultimate CTO Checklist <span class="muted">v${e(s.checklist_version)}</span></div>
  <h1>${e(targetName)}</h1>
  <p class="meta">${input.orgName ? `${e(input.orgName)} · ` : ""}Audited ${e(s.date)} · ${e(stageLabel)} stage · ${s.totals.total} items</p>
</header>

<section class="hero">
  <div class="grade grade-${s.grade ?? "none"}" aria-label="Grade ${s.grade ?? "not available"}">${s.grade ?? "–"}</div>
  <div class="hero-main">
    <div class="score"><span class="score-num">${s.score ?? "–"}</span><span class="score-of">/ 100</span></div>
    <p class="headline">${e(headline(s))}</p>
    ${s.grade_note ? `<p class="note">${e(s.grade_note)}</p>` : ""}
    ${bar(s.totals)}
    <p class="legend">${e(tallyText(s.totals))} · ${s.coverage}% of items have a verdict</p>
  </div>
</section>

${change}
${critical}
${fixes}

<section class="block">
<h2>By domain</h2>
<table class="domains"><tbody>
${domains}
</tbody></table>
</section>

<section class="block">
<h2>Every item</h2>
<p class="lede">Open a section, then an item, to read the evidence.</p>
${sections}
</section>

${upcoming}
${warnings}

<footer>
<p><strong>How the score works.</strong> Each item has a weight: critical ${catalog.severities.critical.weight}, recommended ${catalog.severities.recommended.weight}, optional ${catalog.severities.optional.weight}. A pass earns the full weight, a partial earns half, a fail earns nothing. Blocked, waived and not-applicable items are left out. One critical failure caps the grade at C. Three or more cap it at D.</p>
<p>Generated by <a href="${e(catalog.homepage)}">The Ultimate CTO Checklist</a>. The results behind this report are plain Markdown files in your own repository.</p>
</footer>
</main>
</body>
</html>
`;
}

/** A short Markdown summary, for a pull request, a chat message or a README. */
export function renderSummaryMarkdown(input: Omit<ReportInput, "results">): string {
  const { scorecard: s, targetName } = input;
  const lines: string[] = [];
  lines.push(`# ${targetName}: CTO Checklist audit (${s.date})`);
  lines.push("");
  lines.push(
    `**Score ${s.score ?? "–"}/100, grade ${s.grade ?? "–"}.** ${headline(s)}${s.grade_note ? ` ${s.grade_note}` : ""}`,
  );
  lines.push("");
  lines.push(`${tallyText(s.totals)}. ${s.coverage}% of ${s.totals.total} items have a verdict.`);
  lines.push("");
  if (s.critical_failures.length) {
    lines.push("## Critical failures", "");
    for (const o of s.critical_failures) lines.push(`- **${o.id}** ${o.title}${o.summary ? `: ${o.summary}` : ""}`);
    lines.push("");
  }
  const rest = s.fixes.filter((o) => !(o.severity === "critical" && o.status === "fail")).slice(0, 10);
  if (rest.length) {
    lines.push("## Fix next", "");
    for (const o of rest) lines.push(`- **${o.id}** (${o.severity}, ${STATUS_LABEL[o.status].toLowerCase()}) ${o.title}`);
    lines.push("");
  }
  lines.push("## By domain", "", "| Domain | Score | Pass | Partial | Fail | Blocked |", "|---|---:|---:|---:|---:|---:|");
  for (const d of s.by_domain) {
    lines.push(`| ${d.title} | ${d.score ?? "–"} | ${d.pass} | ${d.partial} | ${d.fail} | ${d.blocked + d.unaudited} |`);
  }
  lines.push("");
  return lines.join("\n");
}

export const REPORT_CSS = `
:root{--paper:#faf8f4;--card:#fff;--ink:#16130f;--ink2:#4a443c;--muted:#8a8378;--line:#e7e2d8;--brand:#0c4a2c;
--pass:#1a7f4b;--pass-bg:#e3f4ea;--partial:#b26a00;--partial-bg:#fdf0d5;--fail:#c2311f;--fail-bg:#fde5e0;
--blocked:#6b5ca5;--blocked-bg:#ece8f7;--idle:#8a8378;--idle-bg:#efece6;--waived:#3f6b8a;--waived-bg:#e2eef5}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:920px;margin:0 auto;padding:40px 20px 80px}
a{color:var(--brand)}
.muted{color:var(--muted);font-weight:400}
.brand{font-size:13px;letter-spacing:.08em;text-transform:uppercase;font-weight:650;color:var(--brand)}
h1{font:600 clamp(30px,6vw,46px)/1.1 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;margin:10px 0 6px;letter-spacing:-.01em}
.meta{margin:0;color:var(--ink2)}
.hero{display:flex;gap:28px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:28px;margin:28px 0}
.grade{flex:none;width:132px;height:132px;border-radius:50%;display:grid;place-items:center;font:600 76px/1 "Iowan Old Style",Palatino,Georgia,serif;border:5px solid currentColor;transform:rotate(-6deg)}
.grade-A,.grade-B{color:var(--pass)}.grade-C{color:var(--partial)}.grade-D,.grade-F{color:var(--fail)}.grade-none{color:var(--idle)}
.hero-main{flex:1;min-width:0}
.score-num{font:600 54px/1 "Iowan Old Style",Palatino,Georgia,serif}
.score-of{color:var(--muted);margin-left:6px;font-size:18px}
.headline{font-size:19px;margin:8px 0 4px;font-weight:550}
.note{margin:0 0 6px;color:var(--fail);font-size:14px}
.legend{margin:8px 0 0;color:var(--ink2);font-size:14px}
.bar{display:flex;height:10px;border-radius:99px;overflow:hidden;background:var(--idle-bg);gap:2px;margin-top:12px}
.seg{min-width:3px}
.seg.s-pass{background:var(--pass)}.seg.s-partial{background:#e0a030}.seg.s-fail{background:var(--fail)}
.seg.s-blocked{background:var(--blocked)}.seg.s-unaudited{background:#cfc9bd}.seg.s-waived{background:#9fbccf}
.block{margin:44px 0 0}
h2{font:600 26px/1.2 "Iowan Old Style",Palatino,Georgia,serif;margin:0 0 6px;display:flex;align-items:baseline;gap:10px}
h3{font-size:15px;margin:18px 0 6px}
.count{font:600 13px/1 ui-sans-serif,system-ui,sans-serif;background:var(--ink);color:var(--paper);border-radius:99px;padding:4px 9px}
.critical .count{background:var(--fail)}
.lede{margin:0 0 14px;color:var(--ink2)}
.more{color:var(--ink2);font-size:14px}
ul.fixes,ul.rows,ul.plain{list-style:none;margin:0;padding:0}
.fix{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:0 0 10px}
.critical .fix{border-left:4px solid var(--fail)}
.fix-head,.row-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.fix-title{font-weight:600;margin-top:6px}
.fix-sum,.row-sum{color:var(--ink2);font-size:15px;margin-top:3px}
.effort{color:var(--muted);font-size:13px;margin-left:auto}
.id{font:600 13px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--ink2);text-decoration:none;white-space:nowrap}
a.id:hover{text-decoration:underline}
.pill{font-size:12px;font-weight:650;border-radius:99px;padding:3px 9px;white-space:nowrap}
.pill.s-pass{background:var(--pass-bg);color:var(--pass)}.pill.s-partial{background:var(--partial-bg);color:var(--partial)}
.pill.s-fail{background:var(--fail-bg);color:var(--fail)}.pill.s-blocked{background:var(--blocked-bg);color:var(--blocked)}
.pill.s-unaudited{background:var(--idle-bg);color:var(--idle)}.pill.s-waived,.pill.s-not_applicable{background:var(--waived-bg);color:var(--waived)}
.sev{font-size:11px;text-transform:uppercase;letter-spacing:.06em;font-weight:650;color:var(--muted)}
.sev-critical{color:var(--fail)}
table.domains{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.domains th,.domains td{padding:12px 14px;border-top:1px solid var(--line);text-align:left;vertical-align:middle}
.domains tr:first-child th,.domains tr:first-child td{border-top:0}
.domains th{font-weight:600;white-space:nowrap}
.domains .num{font:600 20px/1 "Iowan Old Style",Palatino,Georgia,serif;width:1%;text-align:right}
.domains .bar-cell{width:38%}.domains .bar{margin:0}
.domains .tally{color:var(--ink2);font-size:13px}
details.section{background:var(--card);border:1px solid var(--line);border-radius:12px;margin:0 0 8px}
details.section>summary{display:flex;align-items:center;gap:14px;padding:13px 16px;cursor:pointer;list-style:none}
details.section>summary::-webkit-details-marker,.row summary::-webkit-details-marker{display:none}
details.section>summary::before{content:"+";font:600 18px/1 ui-monospace,monospace;color:var(--muted);width:12px}
details.section[open]>summary::before{content:"–"}
.sec-title{font-weight:600;flex:1;min-width:0}
.sec-score{font:600 18px/1 "Iowan Old Style",Palatino,Georgia,serif;width:34px;text-align:right}
.sec-bar{width:26%}.sec-bar .bar{margin:0}
ul.rows{border-top:1px solid var(--line)}
.row{padding:11px 16px;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.row summary{cursor:pointer;list-style:none}
.row-title{font-weight:550;flex:1;min-width:200px}
.row-sum{padding-left:2px}
.waiver{font-size:13px;color:var(--waived);margin-top:4px}
.detail{margin-top:10px;padding:12px 14px;background:var(--paper);border-radius:8px;font-size:15px;overflow-wrap:anywhere}
.detail h5{margin:14px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted)}
.detail h5:first-child{margin-top:0}
.md p{margin:0 0 8px}.md ul,.md ol{margin:0 0 8px;padding-left:20px}
.md code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;background:#efece6;padding:1px 5px;border-radius:4px}
.md pre{background:#1d1a16;color:#f3efe6;padding:12px;border-radius:8px;overflow:auto}
.md pre code{background:none;padding:0;color:inherit}
.md table{border-collapse:collapse;display:block;overflow:auto}.md th,.md td{border:1px solid var(--line);padding:4px 8px}
ul.plain li{padding:6px 0;border-top:1px solid var(--line)}
ul.plain li:first-child{border-top:0}
.two-col{columns:2;column-gap:32px}.two-col li{break-inside:avoid}
footer{margin-top:56px;padding-top:20px;border-top:1px solid var(--line);color:var(--ink2);font-size:14px}
@media (max-width:640px){
  main{padding:24px 14px 60px}
  .hero{flex-direction:column;align-items:flex-start;padding:20px;gap:16px}
  .grade{width:96px;height:96px;font-size:56px}
  .domains .tally{display:none}.domains .bar-cell{width:34%}.domains th{white-space:normal}
  .sec-bar{display:none}.two-col{columns:1}.effort{margin-left:0;width:100%}
}
@media print{body{background:#fff}main{max-width:none;padding:0}details.section{break-inside:avoid}.hero,.fix{break-inside:avoid}}
`;
