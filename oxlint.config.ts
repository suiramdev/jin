import landminesAll from "@interfere/landmines/configs/all.json" with { type: "json" };
import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";
import { oxslop } from "oxslop/config";
import systomicRules from "systomic/configs/recommended.json" with { type: "json" };
import systomicSuggestions from "systomic/configs/suggestions.json" with { type: "json" };
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";

const asErrors = (rules: Record<string, string>) =>
  Object.fromEntries(
    Object.keys(rules).map((rule) => [rule, "error" as const])
  );

const landmines = {
  jsPlugins: [{ name: "landmines", specifier: "@interfere/landmines" }],
  rules: {
    ...asErrors(landminesAll.rules),
    "landmines/no-comments": ["error", { allow: ["WARNING", "SAFETY"] }],
  },
} satisfies OxlintConfig;

const systomic = {
  jsPlugins: [{ name: "systomic", specifier: "systomic" }],
  settings: { systomic: { alias: { "@/": "" } } },
  rules: asErrors({ ...systomicRules.rules, ...systomicSuggestions.rules }),
} satisfies OxlintConfig;

const slop = oxslop({ strict: true });

export default defineConfig({
  env: core.env,
  extends: [core, react, slop, landmines, systomic],
  ignorePatterns: [
    ...core.ignorePatterns,
    "apps/app/public/**",
    "apps/app/src/env.ts",
    "apps/server/src/env.ts",
    "packages/db/src/env.ts",
    "packages/db/prisma/generated/**",
  ],
});
