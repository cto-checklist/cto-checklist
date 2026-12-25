import type { APIRoute } from "astro";
import { items, sections } from "../lib/catalog";

const base = "https://www.cto-checklist.com";
const paths = [
  "/", "/checklist/", "/how-it-works/", "/start/", "/report/", "/scoring/", "/service/",
  ...sections.map((s) => `/checklist/${s.slug}/`),
  ...items.map((i) => `/checklist/${i.id.toLowerCase()}/`),
];

export const GET: APIRoute = () =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
      .map((p) => `<url><loc>${base}${p}</loc></url>`)
      .join("\n")}\n</urlset>\n`,
    { headers: { "content-type": "application/xml; charset=utf-8" } },
  );
