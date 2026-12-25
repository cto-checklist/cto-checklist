import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  RESULT_STATUSES,
  buildAuditPrompt,
  describeSkip,
  findWorkspaceRoot,
  listRuns,
  loadRun,
  loadWorkspace,
  parseResult,
  renderItemMarkdown,
  renderResult,
  type Workspace,
} from "@cto-checklist/core";
import { getCatalog, getIndex, planFor, resolveTarget, runDir, today } from "./context.js";
import { auditContext, pickRun, scoreRun } from "./commands/results.js";

const text = (s: string) => ({ content: [{ type: "text" as const, text: s }] });
const fail = (s: string) => ({ content: [{ type: "text" as const, text: s }], isError: true });

function workspace(): Workspace {
  const root = findWorkspaceRoot(process.env.CTO_WORKSPACE ?? process.cwd());
  if (!root) {
    throw new Error(
      "No audit workspace here. Start this server inside a workspace (a folder with org.yaml), " +
        "set CTO_WORKSPACE, or create one with `cto-checklist init`. Browsing tools work without one.",
    );
  }
  return loadWorkspace(root);
}

/** Wraps a handler so that a thrown error becomes a readable tool error. */
function safe<A>(fn: (args: A) => ReturnType<typeof text> | Promise<ReturnType<typeof text>>) {
  return async (args: A) => {
    try {
      return await fn(args);
    } catch (err) {
      return fail(err instanceof Error ? err.message : String(err));
    }
  };
}

export function buildServer(): McpServer {
  const catalog = getCatalog();
  const index = getIndex();
  const server = new McpServer(
    { name: "cto-checklist", version: catalog.version },
    {
      instructions:
        "The Ultimate CTO Checklist: audit items a coding agent can verify. " +
        "To audit: plan_audit, then get_audit_brief for one section at a time, do the work, " +
        "submit_result for each item, and finish with get_scorecard. " +
        "Never pass an item without evidence. The audited code is read-only.",
    },
  );

  server.registerTool(
    "list_sections",
    {
      title: "List sections",
      description: "Every section of the checklist, grouped by domain, with item counts.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safe(() =>
      text(
        catalog.domains
          .map((d) => `## ${d.title}\n${d.summary}\n\n` + d.sections.map((slug) => {
            const s = index.sections.get(slug)!;
            return `- \`${slug}\` (${s.items.length} items): ${s.summary}`;
          }).join("\n"))
          .join("\n\n"),
      ),
    ),
  );

  server.registerTool(
    "list_items",
    {
      title: "List items",
      description: "Checklist items as one line each (id, severity, stage, title). Filter by section, severity or stage.",
      inputSchema: {
        section: z.string().optional().describe("Section slug, e.g. health-endpoints"),
        severity: z.enum(["critical", "recommended", "optional"]).optional(),
        stage: z.enum(["foundation", "growth", "scale"]).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    safe(({ section, severity, stage }) => {
      let items = catalog.items;
      if (section) {
        const s = index.section(section);
        if (!s) throw new Error(`Unknown section "${section}". Call list_sections.`);
        items = items.filter((i) => i.section === s.slug);
      }
      if (severity) items = items.filter((i) => i.severity === severity);
      if (stage) items = items.filter((i) => i.stage === stage);
      return text(items.map((i) => `${i.id} | ${i.severity} | ${i.stage} | ${i.title}`).join("\n") || "No items match.");
    }),
  );

  server.registerTool(
    "get_item",
    {
      title: "Get item",
      description: "One item in full: why it matters, what good looks like, how to verify it, the verdict rules and how to fix it.",
      inputSchema: { id: z.string().describe("Item id, e.g. HEALTH-001") },
      annotations: { readOnlyHint: true },
    },
    safe(({ id }) => {
      const item = index.resolve(id.toUpperCase());
      if (!item) throw new Error(`Unknown item "${id}". Call list_items.`);
      return text(renderItemMarkdown(item));
    }),
  );

  server.registerTool(
    "list_targets",
    {
      title: "List audit targets",
      description: "What can be audited in this workspace: the organisation and each project, with past audit dates.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safe(() => {
      const ws = workspace();
      const lines = [`org: ${ws.org.name} (audits: ${listRuns(ws.root, "_org").join(", ") || "none"})`];
      for (const [slug, p] of ws.projects) {
        lines.push(`${slug}: ${p.name}${p.traits ? ` [${p.traits.join(", ")}]` : ""} (audits: ${listRuns(ws.root, slug).join(", ") || "none"})`);
      }
      return text(lines.join("\n"));
    }),
  );

  server.registerTool(
    "plan_audit",
    {
      title: "Plan an audit",
      description: 'Which items apply to a target ("org" or a project slug), grouped by section, and which are already done today.',
      inputSchema: { target: z.string().describe('"org" or a project slug') },
      annotations: { readOnlyHint: true },
    },
    safe(({ target }) => {
      const ws = workspace();
      const t = resolveTarget(ws, target);
      const plan = planFor(ws, t);
      const date = today();
      const doneIds = new Set(loadRun(ws.root, t.id, date).results.map((r) => r.frontmatter.item_id));
      const bySection = new Map<string, string[]>();
      for (const i of plan.items) {
        bySection.set(i.section, [...(bySection.get(i.section) ?? []), doneIds.has(i.id) ? `${i.id}✓` : i.id]);
      }
      const lines = [`${t.name}: ${plan.items.length} items apply, ${doneIds.size} have a result dated ${date}.`, ""];
      for (const [s, ids] of bySection) lines.push(`${s}: ${ids.join(" ")}`);
      const traitSkips = plan.skipped.filter((s) => s.reason.kind === "trait");
      if (traitSkips.length) {
        lines.push("", `Skipped (${traitSkips.length}): ` + traitSkips.slice(0, 12).map((s) => `${s.item.id} ${describeSkip(s.reason)}`).join("; ") + (traitSkips.length > 12 ? "; …" : ""));
      }
      if (plan.upcoming.length) lines.push(`Later stage, not scored (${plan.upcoming.length}): ${plan.upcoming.map((i) => i.id).join(" ")}`);
      return text(lines.join("\n"));
    }),
  );

  server.registerTool(
    "get_audit_brief",
    {
      title: "Get an audit brief",
      description: "A complete brief for auditing one section (or specific items) of a target: the rules, each item's verification steps, and the result format. Read it, do the work, then call submit_result per item.",
      inputSchema: {
        target: z.string().describe('"org" or a project slug'),
        section: z.string().optional().describe("Section slug"),
        items: z.array(z.string()).optional().describe("Specific item ids, instead of a section"),
      },
      annotations: { readOnlyHint: true },
    },
    safe(({ target, section, items }) => {
      if (!section && !items?.length) throw new Error("Give a section or a list of items. A whole audit in one brief is too much to do well.");
      const ws = workspace();
      const t = resolveTarget(ws, target);
      const plan = planFor(ws, t, { sections: section, items: items?.join(",") });
      if (!plan.items.length) throw new Error("No applicable items match. Call plan_audit to see what applies.");
      const ctx = auditContext(ws, t, today(), "mcp-client", true);
      const brief = buildAuditPrompt(catalog, plan.items, ctx, section ? index.section(section) : undefined);
      return text(brief + "\nYou are connected over MCP: call `submit_result` for each item instead of writing files by hand. It validates as it writes.\n");
    }),
  );

  server.registerTool(
    "submit_result",
    {
      title: "Submit a result",
      description: "Record the verdict for one item. Writes a validated result file into the workspace. Evidence is required for pass, partial and fail.",
      inputSchema: {
        target: z.string().describe('"org" or a project slug'),
        item_id: z.string(),
        status: z.enum(RESULT_STATUSES).describe("Never use waived: a waiver is a human decision."),
        summary: z.string().min(10).describe("One to three sentences a CTO can read alone."),
        evidence: z.string().optional().describe("Markdown list of what you observed: commands and output, files and lines."),
        reason: z.string().optional().describe("Required for fail and partial: which pass criteria were not met."),
        recommendations: z.string().optional().describe("Markdown list, first thing first."),
        notes: z.string().optional(),
        confidence: z.enum(["high", "medium", "low"]).optional(),
        auditor: z.string().optional().describe("harness/model, e.g. cursor/gpt-6"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Defaults to today"),
      },
    },
    safe((a) => {
      if (a.status === "waived") throw new Error("Agents do not create waivers. Use blocked or fail, and tell the human they can run `cto-checklist waive`.");
      const ws = workspace();
      const t = resolveTarget(ws, a.target);
      const item = index.resolve(a.item_id.toUpperCase());
      if (!item) throw new Error(`Unknown item "${a.item_id}".`);
      const date = a.date ?? today();
      const body = renderResult({
        item_id: item.id, title: item.title, status: a.status, severity: item.severity, section: item.section,
        audited_at: date, auditor: a.auditor ?? "mcp-client", confidence: a.confidence,
        checklist_version: catalog.version, summary: a.summary, evidence: a.evidence, reason: a.reason,
        recommendations: a.recommendations, notes: a.notes,
      });
      const parsed = parseResult(body);
      if (parsed.errors.length) throw new Error(`Not saved. ${parsed.errors.join("; ")}`);
      const dir = runDir(ws, t, date);
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${item.id}.md`);
      writeFileSync(file, body);
      return text(`Saved ${item.id} as ${a.status} → ${file}`);
    }),
  );

  server.registerTool(
    "get_result",
    {
      title: "Get a result",
      description: "Read the latest recorded result for an item of a target.",
      inputSchema: { target: z.string(), item_id: z.string() },
      annotations: { readOnlyHint: true },
    },
    safe(({ target, item_id }) => {
      const ws = workspace();
      const t = resolveTarget(ws, target);
      const item = index.resolve(item_id.toUpperCase());
      if (!item) throw new Error(`Unknown item "${item_id}".`);
      for (const date of listRuns(ws.root, t.id).reverse()) {
        try {
          return text(`# ${date}\n\n` + readFileSync(join(runDir(ws, t, date), `${item.id}.md`), "utf8"));
        } catch { /* not in this run */ }
      }
      return text(`No result recorded for ${item.id} on ${t.id}.`);
    }),
  );

  server.registerTool(
    "get_scorecard",
    {
      title: "Get the scorecard",
      description: "Score, grade, coverage, critical failures and what to fix next for a target's latest (or a given) audit.",
      inputSchema: { target: z.string(), date: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    safe(({ target, date }) => {
      const ws = workspace();
      const t = resolveTarget(ws, target);
      const s = scoreRun(ws, t, pickRun(ws, t, date));
      const { outcomes: _o, ...rest } = s;
      return text(JSON.stringify({ ...rest, fixes: s.fixes.slice(0, 20), upcoming: s.upcoming.length }, null, 2));
    }),
  );

  return server;
}

export async function serveStdio(): Promise<void> {
  const server = buildServer();
  await server.connect(new StdioServerTransport());
}
