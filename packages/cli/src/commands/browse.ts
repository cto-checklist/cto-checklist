import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { Command } from "commander";
import pc from "picocolors";
import { renderItemMarkdown, type Item } from "@cto-checklist/core";
import { getCatalog, getIndex } from "../context.js";

const SEV_COLOR = { critical: pc.red, recommended: pc.yellow, optional: pc.dim } as const;

export function registerBrowse(program: Command): void {
  program
    .command("list")
    .description("List checklist items")
    .option("--sections", "list sections instead of items")
    .option("-s, --section <slug>", "only this section")
    .option("--severity <level>", "critical, recommended or optional")
    .option("--stage <stage>", "foundation, growth or scale")
    .option("--scope <scope>", "org or project")
    .option("--proposed", "only items still marked as proposed")
    .option("--json", "print JSON")
    .action((o: { sections?: boolean; section?: string; severity?: string; stage?: string; scope?: string; proposed?: boolean; json?: boolean }) => {
      const catalog = getCatalog();
      const index = getIndex();
      if (o.sections) {
        if (o.json) return void console.log(JSON.stringify(catalog.sections, null, 2));
        for (const d of catalog.domains) {
          console.log(pc.bold(`\n${d.title}`));
          for (const slug of d.sections) {
            const s = index.sections.get(slug)!;
            console.log(`  ${slug.padEnd(34)} ${pc.dim(String(s.items.length).padStart(3))}  ${s.title}`);
          }
        }
        console.log(pc.dim(`\n${catalog.sections.length} sections, ${catalog.items.length} items (v${catalog.version})`));
        return;
      }
      let items: Item[] = catalog.items;
      if (o.section) {
        const s = index.section(o.section);
        if (!s) throw new Error(`Unknown section "${o.section}". See: cto-checklist list --sections`);
        items = items.filter((i) => i.section === s.slug);
      }
      if (o.severity) items = items.filter((i) => i.severity === o.severity);
      if (o.stage) items = items.filter((i) => i.stage === o.stage);
      if (o.scope) items = items.filter((i) => (i.scope as string[]).includes(o.scope!));
      if (o.proposed) items = items.filter((i) => i.status === "proposed");
      if (o.json) {
        return void console.log(JSON.stringify(items.map(({ body: _b, ...rest }) => rest), null, 2));
      }
      let last = "";
      for (const i of items) {
        if (i.section !== last) {
          console.log(pc.bold(`\n${index.sections.get(i.section)!.title}`));
          last = i.section;
        }
        const sev = SEV_COLOR[i.severity](i.severity.padEnd(11));
        console.log(`  ${pc.cyan(i.id.padEnd(11))} ${sev} ${i.title}${i.status === "proposed" ? pc.magenta(" (proposed)") : ""}`);
      }
      console.log(pc.dim(`\n${items.length} item${items.length === 1 ? "" : "s"}`));
    });

  program
    .command("show <id>")
    .description("Print one item in full")
    .option("--json", "print JSON")
    .action((id: string, o: { json?: boolean }) => {
      const item = getIndex().resolve(id.toUpperCase());
      if (!item) throw new Error(`Unknown item "${id}". See: cto-checklist list`);
      console.log(o.json ? JSON.stringify(item, null, 2) : renderItemMarkdown(item));
    });

  program
    .command("catalog")
    .description("Write the whole checklist as one JSON file")
    .option("--out <file>", "output path", "catalog.json")
    .action((o: { out: string }) => {
      const catalog = getCatalog();
      const out = resolve(o.out);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, JSON.stringify(catalog, null, 2));
      console.log(`Wrote ${out} (${catalog.sections.length} sections, ${catalog.items.length} items)`);
    });
}
