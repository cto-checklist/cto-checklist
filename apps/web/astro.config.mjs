import { readFileSync } from "node:fs";
import { defineConfig } from "astro/config";

// Addresses from the version 1 site. Each one forwards to its new page.
const legacy = JSON.parse(readFileSync(new URL("./src/lib/legacy-redirects.json", import.meta.url), "utf8"));
const redirects = Object.fromEntries(Object.entries(legacy).map(([from, to]) => [`${from}/`, to]));

export default defineConfig({
  site: "https://www.cto-checklist.com",
  trailingSlash: "always",
  build: { format: "directory" },
  redirects,
  vite: { ssr: { noExternal: ["@cto-checklist/core"] } },
});
