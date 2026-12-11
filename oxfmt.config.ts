import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...ultracite.ignorePatterns,
    ".claude/**",
    ".agents/**",
    ".codex/**",
    ".cursor/**",
    "apps/app/public/**",
    "docs/**",
    ".github/**",
    "spikes/**",
    "packages/db/src/migrations/meta/**",
  ],
});
