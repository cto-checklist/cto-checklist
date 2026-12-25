import type { APIRoute } from "astro";
import { catalog, counts, domains, index, itemsIn } from "../lib/catalog";

const base = "https://www.cto-checklist.com";

export const GET: APIRoute = () => {
  const out: string[] = [];
  out.push(`# ${catalog.name}`, "");
  out.push(
    `> ${counts.items} engineering checks in ${counts.sections} areas. Each check says what good looks like, how to verify it with commands, what counts as pass, partial and fail, and how to fix it. Written so a coding agent can run the audit.`,
    "",
  );
  out.push(
    "Each check is available as plain Markdown at the links below. The whole checklist is one JSON file at " +
      `${base}/checklist.json. To audit a repository, follow a check's "How to verify" steps, do not change any code, and give a verdict using its "Verdict" rules with the evidence you found. If you cannot check something, say what you would need. Do not guess.`,
    "",
  );
  for (const d of domains) {
    out.push(`## ${d.title}`, "");
    for (const slug of d.sections) {
      const sec = index.section(slug)!;
      for (const item of itemsIn(slug)) {
        out.push(`- [${item.id}: ${item.title}](${base}/checklist/${item.id.toLowerCase()}.md): ${item.question} (${sec.title}, ${item.severity})`);
      }
    }
    out.push("");
  }
  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
};
