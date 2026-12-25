// Bundles the checklist content into dist/catalog.json so the published
// package works without the repository around it.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadChecklist } from "../src/load.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../checklist");
const { catalog, issues } = loadChecklist(root);
const errors = issues.filter((i) => i.level === "error");
if (errors.length) {
  for (const e of errors) console.error(`${e.file}: ${e.message}`);
  console.error(`\n${errors.length} error(s). Catalog not built.`);
  process.exit(1);
}
const out = process.argv[2] ? resolve(process.argv[2]) : resolve(here, "../dist/catalog.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(catalog));
console.log(`catalog.json: ${catalog.sections.length} sections, ${catalog.items.length} items`);
