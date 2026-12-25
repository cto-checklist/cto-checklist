import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import YAML from "yaml";
import { parseDoc, splitH2 } from "./frontmatter.js";
import {
  ITEM_HEADINGS,
  ItemFrontmatterSchema,
  ManifestSchema,
  SectionSchema,
  type Catalog,
  type Item,
  type ItemBody,
  type Manifest,
  type Section,
} from "./schema.js";

export interface Issue {
  level: "error" | "warning";
  file: string;
  message: string;
}

export interface LoadResult {
  catalog: Catalog;
  issues: Issue[];
}

function zodMessages(err: { issues: { path: PropertyKey[]; message: string }[] }): string[] {
  return err.issues.map((i) => {
    const path = i.path.map(String).join(".");
    return path ? `${path}: ${i.message}` : i.message;
  });
}

/**
 * Reads a checklist folder (checklist.yaml + sections/<slug>/...) into a
 * Catalog and reports every problem found. The catalog only contains the
 * parts that parsed; treat any "error" issue as "do not publish".
 */
export function loadChecklist(root: string): LoadResult {
  const issues: Issue[] = [];
  const err = (file: string, message: string) => issues.push({ level: "error", file, message });
  const warn = (file: string, message: string) =>
    issues.push({ level: "warning", file, message });

  const manifestPath = join(root, "checklist.yaml");
  if (!existsSync(manifestPath)) {
    throw new Error(`No checklist.yaml found in ${root}`);
  }
  const manifestParsed = ManifestSchema.safeParse(YAML.parse(readFileSync(manifestPath, "utf8")));
  if (!manifestParsed.success) {
    for (const m of zodMessages(manifestParsed.error)) err("checklist.yaml", m);
    throw new Error(
      `checklist.yaml is invalid:\n${issues.map((i) => `  ${i.message}`).join("\n")}`,
    );
  }
  const manifest: Manifest = manifestParsed.data;
  const traits = new Set(Object.keys(manifest.traits));

  const sections: Section[] = [];
  const items: Item[] = [];
  const seenIds = new Map<string, string>();
  const seenPrefixes = new Map<string, string>();
  const listed = new Set<string>();
  let order = 0;

  for (const domain of manifest.domains) {
    for (const slug of domain.sections) {
      order += 1;
      if (listed.has(slug)) {
        err("checklist.yaml", `section "${slug}" is listed in more than one domain`);
        continue;
      }
      listed.add(slug);
      const dir = join(root, "sections", slug);
      const sectionFile = join(dir, "section.yaml");
      const relSection = relative(root, sectionFile);
      if (!existsSync(sectionFile)) {
        err(relSection, `section "${slug}" is listed in checklist.yaml but has no section.yaml`);
        continue;
      }
      const parsed = SectionSchema.safeParse(YAML.parse(readFileSync(sectionFile, "utf8")));
      if (!parsed.success) {
        for (const m of zodMessages(parsed.error)) err(relSection, m);
        continue;
      }
      const meta = parsed.data;
      if (meta.slug !== slug) err(relSection, `slug "${meta.slug}" does not match folder "${slug}"`);
      const prefixOwner = seenPrefixes.get(meta.prefix);
      if (prefixOwner) err(relSection, `prefix ${meta.prefix} is already used by ${prefixOwner}`);
      seenPrefixes.set(meta.prefix, slug);

      const section: Section = { ...meta, domain: domain.id, order, items: [] };
      const files = readdirSync(dir)
        .filter((f) => f.endsWith(".md"))
        .sort();
      if (files.length === 0) warn(relSection, "section has no items");

      for (const file of files) {
        const full = join(dir, file);
        const rel = relative(root, full);
        const doc = parseDoc(readFileSync(full, "utf8"));
        const fm = ItemFrontmatterSchema.safeParse(doc.data);
        if (!fm.success) {
          for (const m of zodMessages(fm.error)) err(rel, m);
          continue;
        }
        const data = fm.data;
        if (`${data.id}.md` !== file) err(rel, `file name must be ${data.id}.md`);
        if (!data.id.startsWith(`${meta.prefix}-`)) {
          err(rel, `id ${data.id} does not use this section's prefix ${meta.prefix}`);
        }
        const dup = seenIds.get(data.id);
        if (dup) err(rel, `id ${data.id} is already defined in ${dup}`);
        seenIds.set(data.id, rel);
        for (const t of data.applies_when) {
          if (!traits.has(t)) err(rel, `applies_when: unknown trait "${t}" (add it to checklist.yaml)`);
        }
        if (data.origin === "proposed" && data.status !== "proposed") {
          err(rel, `origin is "proposed" so status must be "proposed" until Rodric accepts it`);
        }

        const body: ItemBody = {};
        const parts = splitH2(doc.body);
        const known = new Map(ITEM_HEADINGS.map((h) => [h.heading.toLowerCase(), h]));
        let lastIndex = -1;
        for (const part of parts) {
          if (part.heading === "") {
            warn(rel, "text before the first heading is ignored");
            continue;
          }
          const h = known.get(part.heading.toLowerCase());
          if (!h) {
            err(rel, `unknown heading "## ${part.heading}"`);
            continue;
          }
          const idx = ITEM_HEADINGS.indexOf(h);
          if (idx < lastIndex) err(rel, `heading "## ${h.heading}" is out of order`);
          lastIndex = Math.max(lastIndex, idx);
          if (body[h.key] !== undefined) err(rel, `heading "## ${h.heading}" appears twice`);
          if (part.content === "") err(rel, `heading "## ${h.heading}" is empty`);
          body[h.key] = part.content;
        }
        for (const h of ITEM_HEADINGS) {
          if (h.required && body[h.key] === undefined) err(rel, `missing "## ${h.heading}"`);
        }
        if (body.verdict !== undefined) {
          for (const word of ["Pass", "Fail"]) {
            if (!new RegExp(`\\*\\*${word}\\*\\*`).test(body.verdict)) {
              err(rel, `"## Verdict" must define **${word}**`);
            }
          }
        }

        items.push({ ...data, section: slug, domain: domain.id, body });
        section.items.push(data.id);
      }
      sections.push(section);
    }
  }

  // Folders that exist on disk but are not in the manifest.
  const sectionsDir = join(root, "sections");
  if (existsSync(sectionsDir)) {
    for (const name of readdirSync(sectionsDir)) {
      if (!statSync(join(sectionsDir, name)).isDirectory()) continue;
      if (!listed.has(name)) err(`sections/${name}`, "folder is not listed in checklist.yaml");
    }
  }

  // Cross references.
  const legacy = new Map<string, string>();
  for (const item of items) {
    for (const old of item.legacy_ids) {
      const existing = legacy.get(old);
      if (existing) {
        err(seenIds.get(item.id)!, `legacy id ${old} is claimed by both ${existing} and ${item.id}`);
      }
      legacy.set(old, item.id);
    }
  }
  for (const item of items) {
    const file = seenIds.get(item.id)!;
    for (const ref of item.related) {
      if (ref === item.id) err(file, "related: an item cannot reference itself");
      else if (!seenIds.has(ref)) err(file, `related: ${ref} does not exist`);
    }
  }

  const catalog: Catalog = {
    name: manifest.name,
    version: manifest.version,
    license: manifest.license,
    homepage: manifest.homepage,
    severities: manifest.severities,
    stages: manifest.stages,
    scopes: manifest.scopes,
    traits: manifest.traits,
    domains: manifest.domains.map((d) => ({
      id: d.id,
      title: d.title,
      summary: d.summary,
      sections: d.sections.filter((s) => sections.some((x) => x.slug === s)),
    })),
    sections,
    items,
  };
  return { catalog, issues };
}
