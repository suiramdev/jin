import { describe, expect, test } from "bun:test";

import { nextHlc } from "./hlc";
import { mergeFields, stamp } from "./merge";

const phone = nextHlc({ now: 1000, node: "phone" });
const laptop = nextHlc({ now: 2000, node: "laptop" });

const created = { reading: "cháng", meaning: "long" };
const createdVersions = stamp(created, phone);

describe("mergeFields", () => {
  test("edits of different fields on two devices both survive", () => {
    const fixReading = nextHlc({ now: 3000, node: "phone" });
    const fixMeaning = nextHlc({ now: 4000, node: "laptop" });

    const afterReading = mergeFields(
      createdVersions,
      { reading: "zhǎng" },
      stamp({ reading: "zhǎng" }, fixReading)
    );

    const afterMeaning = mergeFields(
      afterReading.versions,
      { meaning: "to grow" },
      stamp({ meaning: "to grow" }, fixMeaning)
    );

    expect(afterReading.changes).toEqual({ reading: "zhǎng" });
    expect(afterMeaning.changes).toEqual({ meaning: "to grow" });

    expect(afterMeaning.versions).toEqual({
      reading: fixReading,
      meaning: fixMeaning,
    });
  });

  test("the later write wins a field, whichever arrives first", () => {
    const later = { meaning: "length" };
    const earlier = { meaning: "long (adj.)" };

    const laterFirst = mergeFields(
      stamp(later, laptop),
      earlier,
      stamp(earlier, phone)
    );

    expect(laterFirst.changes).toEqual({});

    const earlierFirst = mergeFields(
      stamp(earlier, phone),
      later,
      stamp(later, laptop)
    );

    expect(earlierFirst.changes).toEqual(later);
  });

  test("replaying a write changes nothing", () => {
    expect(mergeFields(createdVersions, created, createdVersions)).toEqual({
      changes: {},
      versions: createdVersions,
    });
  });

  test("a field with no version yet takes any write", () => {
    expect(mergeFields({}, created, createdVersions).changes).toEqual(created);
  });

  test("fields merge one by one between two whole rows", () => {
    const survivor = { reading: "chang2", meaning: "long" };

    const loser = { reading: "cháng", meaning: "length" };

    const merged = mergeFields({ reading: laptop, meaning: phone }, loser, {
      reading: phone,
      meaning: laptop,
    });

    expect({ ...survivor, ...merged.changes }).toEqual({
      reading: "chang2",
      meaning: "length",
    });
  });
});
