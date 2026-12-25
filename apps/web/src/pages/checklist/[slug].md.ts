import type { APIRoute } from "astro";
import { renderItemMarkdown } from "@cto-checklist/core";
import { items } from "../../lib/catalog";

export function getStaticPaths() {
  return items.map((item) => ({ params: { slug: item.id.toLowerCase() }, props: { item } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(renderItemMarkdown(props.item), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
