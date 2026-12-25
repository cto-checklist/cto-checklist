import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const tsx = join(repo, "node_modules/.bin/tsx");
const bin = join(repo, "packages/cli/src/bin.ts");
const fixture = join(repo, "packages/core/test/fixtures/checklist");
const env = { ...process.env, CTO_CHECKLIST_DIR: fixture, NO_COLOR: "1" } as Record<string, string>;

function cli(cwd: string, ...args: string[]): string {
  return execFileSync(tsx, [bin, ...args], { cwd, env, encoding: "utf8" });
}

describe("cli and mcp, end to end on the fixture checklist", () => {
  const root = mkdtempSync(join(tmpdir(), "cto-e2e-"));
  let client: Client;
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = (await client.callTool({ name, arguments: args })) as { content: { text: string }[]; isError?: boolean };
    return { text: res.content.map((c) => c.text).join("\n"), isError: Boolean(res.isError) };
  };

  beforeAll(async () => {
    cli(root, "init", ".", "--name", "Acme Labs", "--stage", "foundation");
    cli(root, "project", "add", "web", "--name", "Acme Web", "--traits", "database");
    client = new Client({ name: "test", version: "0" });
    await client.connect(new StdioClientTransport({ command: tsx, args: [bin, "mcp"], cwd: root, env }));
  });
  afterAll(async () => { await client.close(); });

  it("creates a workspace an agent can read", () => {
    expect(readFileSync(join(root, "org.yaml"), "utf8")).toContain("name: Acme Labs");
    expect(readFileSync(join(root, "AGENTS.md"), "utf8")).toContain("cto-checklist prompt");
    expect(cli(root, "plan", "web", "--json")).toContain('"AL-002"');
  });

  it("serves the catalogue over MCP", async () => {
    const tools = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(["get_audit_brief", "get_item", "get_result", "get_scorecard", "list_items", "list_sections", "list_targets", "plan_audit", "submit_result"]);
    expect((await call("list_sections")).text).toContain("`alpha` (5 items)");
    expect((await call("get_item", { id: "al-001" })).text).toContain("## AL-001: Item AL-001 is in place");
    expect((await call("get_item", { id: "NOPE-001" })).isError).toBe(true);
    expect((await call("plan_audit", { target: "web" })).text).toContain("alpha: AL-001 AL-002 AL-005");
  });

  it("hands out a brief and records validated results", async () => {
    const brief = await call("get_audit_brief", { target: "web", section: "alpha" });
    expect(brief.text).toContain("Rules for the auditor");
    expect(brief.text).toContain("call `submit_result`");
    expect((await call("get_audit_brief", { target: "web" })).isError).toBe(true);

    const bad = await call("submit_result", { target: "web", item_id: "AL-001", status: "fail", summary: "It is not there at all." });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain("requires a");
    expect((await call("submit_result", { target: "web", item_id: "AL-001", status: "waived", summary: "Decided to skip this one." })).isError).toBe(true);

    for (const [id, status] of [["AL-001", "pass"], ["AL-002", "partial"], ["AL-005", "fail"], ["SECRET-001", "pass"]] as const) {
      const r = await call("submit_result", {
        target: "web", item_id: id, status, summary: `${id} was checked and is ${status}.`,
        evidence: "- `ls` showed the file", reason: "One criterion missing.", date: "2026-12-01",
      });
      expect(r.isError, r.text).toBe(false);
    }
    expect(existsSync(join(root, "audits/web/2026-12-01/AL-005.md"))).toBe(true);
    expect((await call("get_result", { target: "web", item_id: "AL-005" })).text).toContain("status: fail");

    const score = JSON.parse((await call("get_scorecard", { target: "web" })).text);
    // earned: 5 + 1 + 0 + 5 = 11 of 17
    expect(score.score).toBe(65);
    expect(score.grade).toBe("D");
    expect(score.critical_failures[0].id).toBe("AL-005");
  });

  it("validates, scores, reports, waives and diffs from the CLI", () => {
    expect(cli(root, "validate", "web")).toContain("4 result file(s), 0 error(s)");
    expect(cli(root, "score", "web")).toContain("Grade D");
    cli(root, "waive", "AL-005", "--by", "Jane (CTO)", "--reason", "Accepted until the migration lands.", "--project", "web");
    expect(cli(root, "score", "web", "--json")).toContain('"waived": 1');
    cli(root, "report", "web");
    const html = readFileSync(join(root, "audits/web/2026-12-01/report.html"), "utf8");
    expect(html).toContain("Acme Web");
    expect(html).toContain("Waived by Jane (CTO)");
    expect(html).not.toContain("<script");
    expect(cli(root, "audit", "web", "--date", "2026-12-01", "--dry-run")).toContain("Nothing left to audit");
    expect(cli(root, "audit", "web", "--date", "2026-12-02", "--dry-run")).toContain("4 to audit in 2 runs");
  });
});
