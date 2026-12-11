import { defineConfig } from "oxlint";
import { oxslop } from "oxslop/config";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";

const agentDirectories = [
  ".claude/**",
  ".agents/**",
  ".codex/**",
  ".cursor/**",
];

/**
 * From freenary, without `strict`: its Effect-only rules (no try/catch, no switch) would make
 * Effect the app runtime, which ADR 0002 rules out. `no-comments` keeps JSDoc and SAFETY: comments.
 * A caught `error` is `unknown` by TypeScript's design, so that name joins the default `cause` in staying `unknown`.
 */
const slop = oxslop({
  rules: {
    "no-comments": "error",
    "no-unknown-parameters": ["error", { allowNames: ["cause", "error"] }],
    "no-in-operator": ["error", { allowInTypePredicates: true }],
  },
});

/** Fakes in tests implement a slice of a large interface, so asserting them to the full type is the norm. */
const testRules = {
  "promise/avoid-new": "off",
  "eslint/no-await-in-loop": "off",
  "eslint/max-classes-per-file": "off",
  "oxslop/require-safety-comment-for-type-assertion": "off",
  "oxslop/no-banned-type-assertions": "off",
  "oxslop/no-chained-type-assertions": "off",
} as const;

export default defineConfig({
  env: core.env,
  extends: [core, react, slop],
  ignorePatterns: [
    ...core.ignorePatterns,
    ...agentDirectories,
    "apps/app/public/**",
    "apps/app/src/env.ts",
    "apps/server/src/env.ts",
    "packages/db/src/env.ts",
    "packages/db/src/migrations/**",
  ],
  rules: {
    "react/style-prop-object": ["error", { allow: ["StatusBar"] }],
  },
  overrides: [
    {
      files: ["**/*.config.js", "apps/app/babel-plugins/**"],
      rules: { "unicorn/prefer-module": "off", "node/global-require": "off" },
    },
    {
      files: ["apps/app/babel-plugins/**"],
      rules: { "oxslop/no-comments": "off" },
    },
    {
      files: ["packages/db/src/schema/auth.ts"],
      rules: { "eslint/no-inline-comments": "off" },
    },
    {
      files: ["packages/*/src/index.ts", "packages/db/src/schema/index.ts"],
      rules: {
        "oxslop/no-reexport-only-modules": "off",
        "oxc/no-barrel-file": "off",
      },
    },
    {
      files: ["packages/store/src/reference/**"],
      rules: { "unicorn/require-post-message-target-origin": "off" },
    },
    {
      files: [
        "packages/store/src/reference/web/coordinator.ts",
        "packages/store/src/reference/index.web.ts",
      ],
      rules: { "promise/avoid-new": "off" },
    },
    {
      files: ["packages/store/src/reference/web/coordinator.ts"],
      rules: {
        "eslint/max-classes-per-file": "off",
        "eslint/no-await-in-loop": "off",
      },
    },
    {
      files: ["packages/api/src/upload.ts"],
      rules: { "eslint/no-await-in-loop": "off" },
    },
    {
      files: ["apps/server/src/**"],
      rules: {
        "node/callback-return": "off",
        "promise/prefer-await-to-callbacks": "off",
      },
    },
    {
      files: ["apps/app/lib/account.tsx", "apps/app/lib/sync.tsx"],
      rules: { "react/set-state-in-effect": "off" },
    },
    {
      files: ["scripts/triage/main.ts"],
      rules: { "eslint/complexity": "off" },
    },
    {
      files: ["**/*.test.ts", "**/e2e/**"],
      rules: testRules,
    },
  ],
});
