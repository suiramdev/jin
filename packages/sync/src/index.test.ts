import { describe, expect, test } from "bun:test";

import { clientWritable, serverOwned, syncedTables } from ".";

describe.each(syncedTables)("$name", (table) => {
  const writable: readonly string[] = clientWritable[table.name];
  const owned: readonly string[] = serverOwned[table.name];

  test("every synced field is client-writable or server-owned", () => {
    expect([...writable, ...owned].toSorted()).toEqual(
      table.fields.map((field) => field.name).toSorted()
    );
  });

  test("no field is both", () => {
    expect(writable.filter((field) => owned.includes(field))).toEqual([]);
  });
});
