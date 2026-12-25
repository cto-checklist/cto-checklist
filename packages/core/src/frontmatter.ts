import YAML from "yaml";

export interface ParsedDoc {
  data: Record<string, unknown>;
  body: string;
}

/** Splits a Markdown file into YAML frontmatter and body. */
export function parseDoc(text: string): ParsedDoc {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(src);
  if (!m) return { data: {}, body: src };
  const parsed = YAML.parse(m[1] ?? "") as unknown;
  const data =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  return { data, body: src.slice(m[0].length) };
}

export function stringifyDoc(data: Record<string, unknown>, body: string): string {
  const fm = YAML.stringify(data, { lineWidth: 0 }).trimEnd();
  return `---\n${fm}\n---\n\n${body.trim()}\n`;
}

export interface BodySection {
  heading: string;
  content: string;
}

/**
 * Splits a Markdown body on its `## ` headings. Headings inside fenced code
 * blocks are ignored. Text before the first heading is returned under "".
 */
export function splitH2(body: string): BodySection[] {
  const out: BodySection[] = [];
  let current: BodySection = { heading: "", content: "" };
  let fence: string | null = null;
  for (const line of body.split("\n")) {
    const f = /^\s*(```+|~~~+)/.exec(line);
    if (f) {
      const marker = f[1]!.slice(0, 3);
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
    }
    const h = fence === null ? /^##\s+(.+?)\s*$/.exec(line) : null;
    if (h) {
      out.push(current);
      current = { heading: h[1]!, content: "" };
    } else {
      current.content += line + "\n";
    }
  }
  out.push(current);
  return out
    .map((s) => ({ heading: s.heading, content: s.content.trim() }))
    .filter((s) => s.heading !== "" || s.content !== "");
}
