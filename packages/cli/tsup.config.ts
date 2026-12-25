import { defineConfig } from "tsup";

// The core library is bundled in, so the published CLI is one self-contained package.
export default defineConfig({
  entry: ["src/bin.ts"],
  format: ["esm"],
  clean: true,
  noExternal: ["@cto-checklist/core"],
});
