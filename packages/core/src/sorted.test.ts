import { describe, expect, test } from "bun:test";

import { sorted } from "./sorted";

describe("sorted", () => {
  test("sorts a copy, keeping equal values in their order", () => {
    const values = [
      { key: 2, name: "b" },
      { key: 1, name: "a" },
      { key: 2, name: "c" },
      { key: 1, name: "d" },
    ];

    expect(
      sorted(values, (a, b) => a.key - b.key).map((value) => value.name)
    ).toEqual(["a", "d", "b", "c"]);

    expect(values.map((value) => value.name)).toEqual(["b", "a", "c", "d"]);
  });
});
