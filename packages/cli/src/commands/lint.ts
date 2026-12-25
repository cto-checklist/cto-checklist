import type { Command } from "commander";
import pc from "picocolors";
import { loadChecklist } from "@cto-checklist/core";
import { findChecklistDir } from "../paths.js";

export function registerLint(program: Command): void {
  program
    .command("lint")
    .description("Check the checklist content for mistakes (for people editing the standard)")
    .option("--dir <path>", "checklist folder (defaults to the one in this repository)")
    .option("--only <section>", "show only problems inside one section folder")
    .action((opts: { dir?: string; only?: string }) => {
      const dir = findChecklistDir(opts.dir);
      if (!dir) throw new Error("No checklist folder found. Pass --dir.");
      const { catalog, issues } = loadChecklist(dir);
      let shown = issues;
      if (opts.only) {
        const prefix = `sections/${opts.only}/`;
        shown = issues.filter((i) => {
          if (!i.file.startsWith(prefix)) return false;
          // While sections are being written in parallel, a reference to an
          // item in another section may not exist yet. Hide those here.
          const m = /^related: ([A-Z0-9]+)-\d{3} does not exist$/.exec(i.message);
          if (m) {
            const own = catalog.sections.find((s) => s.slug === opts.only)?.prefix;
            if (m[1] !== own) return false;
          }
          return true;
        });
      }
      for (const i of shown) {
        const tag = i.level === "error" ? pc.red("error") : pc.yellow("warn ");
        console.log(`${tag} ${pc.dim(i.file)} ${i.message}`);
      }
      const errors = shown.filter((i) => i.level === "error").length;
      const scope = opts.only ? `section ${opts.only}` : "checklist";
      const count = opts.only
        ? catalog.items.filter((i) => i.section === opts.only).length
        : catalog.items.length;
      console.log(
        `\n${scope}: ${count} items, ${errors} error(s), ${shown.length - errors} warning(s)`,
      );
      if (errors) process.exit(1);
    });
}
