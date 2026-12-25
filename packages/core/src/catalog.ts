import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Catalog, Item, Section } from "./schema.js";

/** Loads the catalog bundled with the published package (dist/catalog.json). */
export function loadBundledCatalog(): Catalog | null {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const candidate of [join(here, "catalog.json"), join(here, "../dist/catalog.json")]) {
    if (existsSync(candidate)) return JSON.parse(readFileSync(candidate, "utf8")) as Catalog;
  }
  return null;
}

export class CatalogIndex {
  readonly items = new Map<string, Item>();
  readonly sections = new Map<string, Section>();
  private readonly legacyByItem = new Map<string, Item[]>();
  private readonly sectionByLegacy = new Map<string, Section>();

  constructor(readonly catalog: Catalog) {
    for (const s of catalog.sections) {
      this.sections.set(s.slug, s);
      if (s.legacy_id) this.sectionByLegacy.set(s.legacy_id, s);
    }
    for (const i of catalog.items) {
      this.items.set(i.id, i);
      for (const old of i.legacy_ids) {
        const list = this.legacyByItem.get(old) ?? [];
        list.push(i);
        this.legacyByItem.set(old, list);
      }
    }
  }

  item(id: string): Item | undefined {
    return this.items.get(id);
  }

  section(slugOrLegacy: string): Section | undefined {
    return this.sections.get(slugOrLegacy) ?? this.sectionByLegacy.get(slugOrLegacy);
  }

  itemsIn(sectionSlug: string): Item[] {
    const s = this.sections.get(sectionSlug);
    return s ? s.items.map((id) => this.items.get(id)!).filter(Boolean) : [];
  }

  /**
   * Maps an id found in an audit result to a current item. v1 reused the
   * SEC- prefix for two sections, so a result's `section` decides which item
   * an old id means.
   */
  resolve(id: string, sectionHint?: string): Item | undefined {
    const renamed = this.legacyByItem.get(id) ?? [];
    if (sectionHint && renamed.length) {
      const hinted = this.section(sectionHint);
      const match = renamed.find((i) => i.section === hinted?.slug);
      if (match) return match;
    }
    return this.items.get(id) ?? renamed[0];
  }

  domainTitle(id: string): string {
    return this.catalog.domains.find((d) => d.id === id)?.title ?? id;
  }
}
