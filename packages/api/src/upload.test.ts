import { describe, expect, test } from "bun:test";

import type { clientWritable } from "@jin/sync";
import { SCHEMA_VERSION } from "@jin/sync";

import { MAX_UPLOAD_OPS, contract, uploadOp } from "./contract";
import { isSupportedSchemaVersion, planOp } from "./upload";

const id = "01a26554-6818-77c1-82c6-0e53a63bf6ea";

const accepts = (op: Record<string, string | Record<string, string>>) =>
  uploadOp.safeParse(op).success;

describe("sync.upload contract", () => {
  test("accepts the ops PowerSync queues", () => {
    const put = { op: "PUT", table: "notes", id, data: { body: "hi" } };

    expect(accepts(put)).toBe(true);
    expect(accepts({ op: "DELETE", table: "notes", id })).toBe(true);
  });

  test("rejects unknown tables, ops and non-UUID ids", () => {
    expect(accepts({ op: "PUT", table: "user", id })).toBe(false);
    expect(accepts({ op: "TRUNCATE", table: "notes", id })).toBe(false);
    expect(accepts({ op: "PUT", table: "notes", id: "1" })).toBe(false);
  });

  test("caps a batch", () => {
    const schema = contract.sync.upload["~orpc"].inputSchema;

    const ops = Array.from({ length: MAX_UPLOAD_OPS + 1 }, () => ({
      op: "DELETE",
      table: "notes",
      id,
    }));

    expect(schema?.["~standard"].validate({ ops })).toMatchObject({
      issues: expect.any(Array),
    });
  });
});

describe("schema versions", () => {
  test("the server accepts the current client schema and the one before", () => {
    expect(isSupportedSchemaVersion(SCHEMA_VERSION)).toBe(true);
    expect(isSupportedSchemaVersion(SCHEMA_VERSION - 1)).toBe(true);
    expect(isSupportedSchemaVersion(SCHEMA_VERSION - 2)).toBe(false);
    expect(isSupportedSchemaVersion(SCHEMA_VERSION + 1)).toBe(false);
  });
});

const everyWordField = {
  characters: "長",
  reading: "cháng",
  meaning: "long",
  origin: "manual",
  import_id: null,
  created_at: "2026-12-11T10:00:00.000Z",
  updated_at: "2026-12-11T10:00:00.000Z",
} satisfies Record<(typeof clientWritable.words)[number], string | null>;

const fieldsOf = (plan: ReturnType<typeof planOp>) =>
  plan.outcome === "apply" && plan.write.write !== "delete"
    ? plan.write.fields
    : undefined;

describe("planning an op", () => {
  test("a put keeps every client-writable field", () => {
    const plan = planOp({
      op: "PUT",
      table: "words",
      id,
      data: everyWordField,
    });

    expect(fieldsOf(plan)).toEqual(everyWordField);
  });

  test("a patch keeps only the client-writable fields it carries", () => {
    const plan = planOp({
      op: "PATCH",
      table: "words",
      id,
      data: { meaning: "length", user_id: "someone-else", versions: "{}" },
    });

    expect(fieldsOf(plan)).toEqual({ meaning: "length" });
  });

  test("a patch with no client-writable field is skipped", () => {
    const plan = planOp({
      op: "PATCH",
      table: "words",
      id,
      data: { natural_key: "x" },
    });

    expect(plan).toEqual({ outcome: "skip" });
  });

  test("a settings put with every field at its default still creates the row", () => {
    expect(planOp({ op: "PUT", table: "settings", id, data: {} }).outcome).toBe(
      "apply"
    );
  });

  test("a settings put may carry only the fields it sets", () => {
    const plan = planOp({
      op: "PUT",
      table: "settings",
      id,
      data: { daily_goal: 30, time_zone: "Asia/Taipei" },
    });

    expect(fieldsOf(plan)).toEqual({
      daily_goal: 30,
      time_zone: "Asia/Taipei",
    });
  });

  test.each([
    ["an incomplete word", "words", { characters: "長" }],
    ["an unknown origin", "words", { ...everyWordField, origin: "magic" }],
    ["an unknown time zone", "settings", { time_zone: "Mars/Olympus" }],
    ["a reminder time out of range", "settings", { reminder_time: "25:00" }],
    [
      "an unknown import kind",
      "imports",
      { kind: "fax", created_at: "2026-12-11T10:00:00.000Z" },
    ],
  ] as const)("rejects %s", (_name, table, fields) => {
    expect(planOp({ op: "PUT", table, id, data: fields }).outcome).toBe(
      "reject"
    );
  });

  test("a review must name a known skill, rating and exercise", () => {
    const answer = {
      word_id: id,
      skill: "meaning",
      rating: "good",
      exercise: "recognition",
      reviewed_at: "2026-12-12T10:00:00.000Z",
    };

    expect(
      planOp({ op: "PUT", table: "reviews", id, data: answer }).outcome
    ).toBe("apply");

    for (const wrong of [
      { skill: "grammar" },
      { rating: "perfect" },
      { exercise: "flashcards" },
      { word_id: "not-a-word" },
      { skill: "writing" },
    ]) {
      expect(
        planOp({
          op: "PUT",
          table: "reviews",
          id,
          data: { ...answer, ...wrong },
        }).outcome
      ).toBe("reject");
    }
  });

  test("clients cannot write aliases", () => {
    expect(planOp({ op: "DELETE", table: "aliases", id }).outcome).toBe(
      "reject"
    );
  });
});
