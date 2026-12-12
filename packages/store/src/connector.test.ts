import { describe, expect, mock, test } from "bun:test";

import { SCHEMA_VERSION } from "@jin/sync";

import { Connector, toUploadOp, uploadQueued } from "./connector";
import type { QueuedOp, UploadQueue } from "./connector";

const queueOf = (crud: QueuedOp[], complete: () => Promise<void>) =>
  ({
    getCrudBatch: () => Promise.resolve({ crud, complete }),
  }) satisfies UploadQueue;

const nothingUploaded = () => Promise.resolve({ applied: 0, rejected: [] });

const offline = () => Promise.reject(new TypeError("Network request failed"));

describe("Connector", () => {
  test("credentials point at the PowerSync service, or are null when signed out", async () => {
    const signedIn = new Connector({
      upload: nothingUploaded,
      powersyncUrl: "http://sync",
      fetchToken: () => Promise.resolve("jwt"),
    });

    expect(await signedIn.fetchCredentials()).toEqual({
      endpoint: "http://sync",
      token: "jwt",
    });

    const signedOut = new Connector({
      upload: nothingUploaded,
      powersyncUrl: "http://sync",
      fetchToken: () => Promise.resolve(null),
    });

    expect(await signedOut.fetchCredentials()).toBeNull();
  });
});

describe("uploadQueued", () => {
  test("uploads the queued batch with the schema version, then completes it", async () => {
    const upload = mock(() => Promise.resolve({ applied: 1, rejected: [] }));
    const complete = mock(() => Promise.resolve());

    const crud = [
      { op: "PUT", table: "notes", id: "0190-a", opData: { body: "hi" } },
    ];

    await uploadQueued(queueOf(crud, complete), upload);

    expect(upload).toHaveBeenCalledWith({
      schemaVersion: SCHEMA_VERSION,
      ops: [
        {
          op: "PUT",
          table: "notes",
          id: "0190-a",
          data: { body: "hi" },
        },
      ],
    });

    expect(complete).toHaveBeenCalledTimes(1);
  });

  test("a failed upload leaves the batch queued for the next retry", async () => {
    const complete = mock(() => Promise.resolve());

    const queue = queueOf(
      [{ op: "DELETE", table: "notes", id: "x" }],
      complete
    );

    await expect(uploadQueued(queue, offline)).rejects.toThrow(
      "Network request failed"
    );

    expect(complete).not.toHaveBeenCalled();
  });

  test("a delete carries no data", () => {
    expect(toUploadOp({ op: "DELETE", table: "notes", id: "x" })).toEqual({
      op: "DELETE",
      table: "notes",
      id: "x",
      data: undefined,
      hlc: undefined,
    });
  });

  test("metadata that is not an HLC is left out rather than blocking the queue", () => {
    expect(
      toUploadOp({ op: "DELETE", table: "words", id: "x", metadata: "{" }).hlc
    ).toBeUndefined();
  });

  test("a write's HLC travels from its metadata", () => {
    const hlc = "001765000000000-0000-phone";

    expect(
      toUploadOp({
        op: "PATCH",
        table: "words",
        id: "x",
        opData: { meaning: "long" },
        metadata: JSON.stringify({ hlc }),
      }).hlc
    ).toBe(hlc);
  });
});
