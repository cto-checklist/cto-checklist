import type { APIRoute } from "astro";
import { sampleAudit } from "../lib/sample";

export const GET: APIRoute = () =>
  new Response(sampleAudit().html.replace("<head>", '<head>\n<meta name="robots" content="noindex">\n<base target="_top">'), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
