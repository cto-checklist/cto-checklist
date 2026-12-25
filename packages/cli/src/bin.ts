#!/usr/bin/env node
import { Command } from "commander";
import { registerAudit } from "./commands/audit.js";
import { registerBrowse } from "./commands/browse.js";
import { registerExtras } from "./commands/extras.js";
import { registerLint } from "./commands/lint.js";
import { registerResults } from "./commands/results.js";
import { registerWorkspace } from "./commands/workspace.js";

const program = new Command();
program
  .name("cto-checklist")
  .description("Audit any codebase against The Ultimate CTO Checklist, with the coding agent you already use.")
  .version("2.0.1")
  .showHelpAfterError("(run with --help for usage)");

registerWorkspace(program);
registerAudit(program);
registerResults(program);
registerBrowse(program);
registerLint(program);
registerExtras(program);

program
  .command("mcp")
  .description("Start an MCP server over stdio, so any MCP-capable agent can browse items and record results")
  .action(async () => {
    const { serveStdio } = await import("./mcp.js");
    await serveStdio();
  });

program.parseAsync().catch((err: unknown) => {
  console.error(`\x1b[31merror\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
