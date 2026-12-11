import { describe, expect, mock, test } from "bun:test";

import type { ApiClient } from "@jin/api/contract";
import { SCHEMA_VERSION } from "@jin/sync";
import type { CommonPowerSyncDatabase } from "@powersync/common";

import { Connector, toUploadOp } from "./connector";

const fakeApi = <Input, Output>(upload: (input: Input) => Promise<Output>) =>
  ({ sync: { upload } }) as unknown as ApiClient;

describe("Connector", () => {
  test("credentials point at the PowerSync service, or are null when signed out", async () => {
    const signedIn = new Connector({
      api: fakeApi(() => Promise.resolve({})),
      powersyncUrl: "http://sync",
      fetchToken: () => Promise.resolve("jwt"),
    });

    expect(await signedIn.fetchCredentials()).toEqual({
      endpoint: "http://sync",
      token: "jwt",
    });

    const signedOut = new Connector({
      api: fakeApi(() => Promise.resolve({})),
      powersyncUrl: "http://sync",
      fetchToken: () => Promise.resolve(null),
    });

    expect(await signedOut.fetchCredentials()).toBeNull();
  });

  test("uploads the queued batch with the schema version, then completes it", async () => {
    const upload = mock(() => Promise.resolve({ applied: 1, rejected: [] }));
    const complete = mock(() => Promise.resolve());
    const crud = [
      { op: "PUT", table: "notes", id: "0190-a", opData: { body: "hi" } },
    ];

    const database = {
      getCrudBatch: () => Promise.resolve({ crud, complete }),
    } as unknown as CommonPowerSyncDatabase;

    await new Connector({
      api: fakeApi(upload),
      powersyncUrl: "",
      fetchToken: () => Promise.resolve(null),
    }).uploadData(database);

    expect(upload).toHaveBeenCalledWith({
      schemaVersion: SCHEMA_VERSION,
      ops: [{ op: "PUT", table: "notes", id: "0190-a", data: { body: "hi" } }],
    });

    expect(complete).toHaveBeenCalledTimes(1);
  });

  test("a failed upload leaves the batch queued for the next retry", async () => {
    const complete = mock(() => Promise.resolve());
    const database = {
      getCrudBatch: () =>
        Promise.resolve({
          crud: [{ op: "DELETE", table: "notes", id: "x" }],
          complete,
        }),
    } as unknown as CommonPowerSyncDatabase;

    const connector = new Connector({
      api: fakeApi(() =>
        Promise.reject(new TypeError("Network request failed"))
      ),
      powersyncUrl: "",
      fetchToken: () => Promise.resolve(null),
    });

    await expect(connector.uploadData(database)).rejects.toThrow(
      "Network request failed"
    );

    expect(complete).not.toHaveBeenCalled();
  });

  test("a delete carries no data", () => {
    expect(toUploadOp({ op: "DELETE", table: "notes", id: "x" })).toEqual({
      op: "DELETE",
      table: "notes",
      id: "x",
    });
  });
});
