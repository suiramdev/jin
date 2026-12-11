import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf-8");

describe("pull request template", () => {
  test("the triage package tests against the template GitHub shows", () => {
    expect(read("packages/triage/src/readiness/pull-request-template.md")).toBe(
      read(".github/pull_request_template.md")
    );
  });
});
