import { describe, expect, test } from "bun:test";

import { mergeReadings, parseLine, popularity } from "./cedict";

const entry = (line: string) => {
  const parsed = parseLine(line);

  if (!parsed) {
    throw new Error(`Not a CC-CEDICT entry: ${line}`);
  }

  return parsed;
};

describe("parseLine", () => {
  test("a Taiwan reading becomes the entry's reading, CC-CEDICT's the mainland one", () => {
    expect(
      entry(
        "垃圾 垃圾 [la1 ji1] /trash/refuse/garbage/(coll.) of poor quality/Taiwan pr. [le4 se4]/"
      )
    ).toEqual({
      traditional: "垃圾",
      simplified: "垃圾",
      reading: "le4 se4",
      mainland: "la1 ji1",
      meanings: ["trash", "refuse", "garbage", "(coll.) of poor quality"],
      classifiers: [],
    });
  });

  test("a Taiwan reading for one sense stays in that meaning", () => {
    const long = entry(
      "長 长 [chang2] /long/(literary) surplus; spare (Taiwan pr. [zhang4])/"
    );

    expect(long.reading).toBe("chang2");

    expect(long.mainland).toBeNull();

    expect(long.meanings).toContain(
      "(literary) surplus; spare (Taiwan pr. [zhang4])"
    );
  });

  test("classifiers are split from the meanings", () => {
    expect(
      entry("杯子 杯子 [bei1 zi5] /cup/glass/CL:個|个[ge4],隻|只[zhi1]/")
    ).toMatchObject({
      meanings: ["cup", "glass"],
      classifiers: [
        { traditional: "個", simplified: "个", reading: "ge4" },
        { traditional: "隻", simplified: "只", reading: "zhi1" },
      ],
    });
  });

  test("comments and blank lines are not entries", () => {
    expect(parseLine("#! version=1")).toBeNull();

    expect(parseLine("")).toBeNull();
  });
});

describe("mergeReadings", () => {
  test("keeps one entry per reading, merging a proper noun after the word", () => {
    const merged = mergeReadings([
      entry("亞 亚 [Ya4] /Asia/Asian/Taiwan pr. [Ya3]/"),
      entry("亞 亚 [ya4] /second/next to/Taiwan pr. [ya3]/"),
      entry("長 长 [chang2] /long/"),
      entry("長 长 [zhang3] /chief/"),
    ]);

    expect(
      merged.map(({ traditional, reading, mainland, meanings }) => ({
        traditional,
        reading,
        mainland,
        meanings,
      }))
    ).toEqual([
      {
        traditional: "亞",
        reading: "ya3",
        mainland: "ya4",
        meanings: ["second", "next to", "Asia", "Asian"],
      },
      {
        traditional: "長",
        reading: "chang2",
        mainland: null,
        meanings: ["long"],
      },
      {
        traditional: "長",
        reading: "zhang3",
        mainland: null,
        meanings: ["chief"],
      },
    ]);
  });
});

describe("popularity", () => {
  test("counts the other headwords that contain each one", () => {
    const counts = popularity(["電", "電話", "電腦", "手機", "電話卡"]);

    expect(counts.get("電")).toBe(3);

    expect(counts.get("電話")).toBe(1);

    expect(counts.get("手機")).toBeUndefined();
  });
});
