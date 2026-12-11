import { describe, expect, test } from "bun:test";

import { SCHEMA_VERSION, clientWritable } from "@jin/sync";

import { MAX_UPLOAD_OPS, contract, uploadOp } from "./contract";
import { isSupportedSchemaVersion, planNoteOp } from "./upload";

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

const everyClientField = {
  body: "你好",
  created_at: "2026-12-11T10:00:00.000Z",
} satisfies Record<(typeof clientWritable.notes)[number], string>;

const writtenColumns = (columns: Record<string, string | undefined> = {}) =>
  Object.values(columns).filter((value) => value !== undefined);

describe("planning a note op", () => {
  test("a put writes every client-writable field to a column", () => {
    const plan = planNoteOp({
      op: "PUT",
      table: "notes",
      id,
      data: everyClientField,
    });

    expect(plan.write).toBe("upsert");

    expect(writtenColumns(plan.columns)).toHaveLength(
      clientWritable.notes.length
    );
  });

  test("a patch writes the client-writable fields it carries", () => {
    const plan = planNoteOp({
      op: "PATCH",
      table: "notes",
      id,
      data: { body: "再见", user_id: "someone-else" },
    });

    expect(plan.write).toBe("update");
    expect(writtenColumns(plan.columns)).toEqual(["再见"]);
  });

  test("a patch with no client-writable field writes nothing", () => {
    const plan = planNoteOp({
      op: "PATCH",
      table: "notes",
      id,
      data: { user_id: "someone-else" },
    });

    expect(plan).toEqual({});
  });

  test("an invalid put is an error", () => {
    const plan = planNoteOp({ op: "PUT", table: "notes", id, data: {} });

    expect(plan.error).toBeDefined();
  });
});
