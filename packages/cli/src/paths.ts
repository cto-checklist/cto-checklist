import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Finds the checklist content folder when running from a checkout of the
 * repository. Returns null when running from an installed package, where the
 * bundled catalog is used instead.
 */
export function findChecklistDir(start?: string): string | null {
  const candidates = [start, process.env.CTO_CHECKLIST_DIR].filter(Boolean) as string[];
  for (const c of candidates) {
    if (existsSync(join(c, "checklist.yaml"))) return resolve(c);
  }
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, "checklist", "checklist.yaml");
    if (existsSync(candidate)) return dirname(candidate);
    dir = dirname(dir);
  }
  return null;
}
