import { describe, expect, test } from "bun:test";

import { SCHEMA_VERSION } from "@jin/sync";

import { MAX_UPLOAD_OPS, contract, uploadOp } from "./contract";
import { isSupportedSchemaVersion } from "./upload";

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
