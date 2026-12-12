import { describe, expect, test } from "bun:test";

import { HLC_PATTERN, latestHlc, nextHlc } from "./hlc";

const at = (now: number, ...seen: string[]) =>
  nextHlc({ now, node: "phone", after: seen[0] });

describe("nextHlc", () => {
  test("follows the wall clock when it is ahead of what the writer saw", () => {
    expect(at(1000)).toBe("000000000001000-0000-phone");
    expect(at(2000, at(1000))).toBe("000000000002000-0000-phone");
  });

  test("a clock that runs behind still writes after what it saw", () => {
    const seen = nextHlc({ now: 5000, node: "laptop" });
    const next = at(1000, seen);

    expect(next > seen).toBe(true);
    expect(next).toBe("000000000005000-0001-phone");
  });

  test("text order is clock order, across counter and wall digits", () => {
    const hlcs = [at(9), at(10), at(10, at(10)), at(100_000_000_000)];

    expect(hlcs.toSorted()).toEqual(hlcs);
  });

  test("the counter rolls over into the next millisecond", () => {
    expect(at(0, "000000000001000-zzzz-laptop")).toBe(
      "000000000001001-0000-phone"
    );
  });

  test("matches its own pattern", () => {
    expect(at(1_765_000_000_000)).toMatch(HLC_PATTERN);
  });
});

describe("latestHlc", () => {
  test("picks the latest, or nothing from nothing", () => {
    expect(latestHlc([at(2), at(3), at(1)])).toBe(at(3));
    expect(latestHlc([])).toBeUndefined();
  });
});
