import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { buildReferenceDb } from "@jin/reference/build";
import { CEDICT_SAMPLE } from "@jin/reference/sample";
import type { BindingSpec, Database } from "@sqlite.org/sqlite-wasm";

import type { ReferenceDb } from "./port";
import { searchDictionary } from "./search";

let built: Database;
let db: ReferenceDb;

beforeAll(async () => {
  ({ db: built } = await buildReferenceDb({
    text: CEDICT_SAMPLE,
    sha256: "sample",
    url: "sample",
  }));

  db = {
    query: (sql, params) => {
      // SAFETY: searchDictionary binds strings and numbers only.
      const bind = params as BindingSpec;

      return Promise.resolve(
        built.exec({ sql, bind, returnValue: "resultRows", rowMode: "object" })
      );
    },
  };
});

afterAll(() => {
  built.close();
});

const headwords = async (input: string, limit = 20) => {
  const found = await searchDictionary(db, input, limit);

  return found.map(
    ({ entry }) => `${entry.traditional} ${entry.reading.pinyin}`
  );
};

const first = async (input: string) => {
  const [found] = await headwords(input);

  return found;
};

describe("searchDictionary by characters", () => {
  test("the exact word first, then words that start with it, Traditional or Simplified", async () => {
    expect(await headwords("電")).toEqual([
      "電 diàn",
      "電腦 diànnǎo",
      "電視 diànshì",
      "電話 diànhuà",
    ]);

    expect(await headwords("电话")).toEqual(["電話 diànhuà"]);
  });

  test("every reading is its own result", async () => {
    expect(await headwords("長")).toEqual(["長 cháng", "長 zhǎng"]);
  });
});

describe("searchDictionary by pinyin", () => {
  test("toneless: 'dian' finds 點, 電 and 店 before longer words", async () => {
    const found = await headwords("dian", 6);

    expect(found.slice(0, 3).toSorted()).toEqual(
      ["點 diǎn", "電 diàn", "店 diàn"].toSorted()
    );

    expect(found.slice(3)).toEqual(["典 diǎn", "墊 diàn", "殿 diàn"]);
  });

  test("tone marks and tone numbers narrow to that tone", async () => {
    expect(await headwords("diǎn")).toEqual([
      "點 diǎn",
      "典 diǎn",
      "點心 diǎnxin",
    ]);

    expect(await headwords("dian3")).toEqual(await headwords("diǎn"));
  });

  test("a word, with or without spaces and tones", async () => {
    const found = await Promise.all(
      ["dianhua", "dian hua", "diànhuà", "dian4hua4", "dianhua4"].map(first)
    );

    expect(new Set(found)).toEqual(new Set(["電話 diànhuà"]));
  });

  test("a tone number marks only the syllable before it", async () => {
    expect(await first("dianhua4")).toBe("電話 diànhuà");

    expect(await headwords("dianhua3")).toEqual([]);
  });

  test("a tone belongs to its own syllable: xian1 is not Xī'ān", async () => {
    expect(await headwords("xian1")).not.toContain("西安 Xī'ān");

    expect(await headwords("xi1an1")).toContain("西安 Xī'ān");

    expect(await headwords("Xī'ān")).toContain("西安 Xī'ān");
  });

  test("finds a word by its mainland reading too, and shows the Taiwan one", async () => {
    const [found] = await searchDictionary(db, "laji");

    expect(found?.entry).toMatchObject({
      traditional: "垃圾",
      reading: { numbered: "le4 se4", pinyin: "lèsè" },
      mainland: { numbered: "la1 ji1", pinyin: "lājī" },
    });

    expect(found?.match).toBe("pinyin");
  });

  test("ü can be typed as v or u", async () => {
    expect(await headwords("lv4")).toContain("綠 lǜ");

    expect(await headwords("nu3")).toContain("女 nǚ");
  });
});

describe("searchDictionary by English meaning", () => {
  test("an exact meaning comes first, the verb form counts as exact", async () => {
    const [apple] = await searchDictionary(db, "apple");

    expect(apple).toMatchObject({
      entry: { traditional: "蘋果", reading: { pinyin: "píngguǒ" } },
      match: "meaning",
    });

    expect(await first("eat")).toBe("吃 chī");
  });

  test("matches word forms and prefixes", async () => {
    expect(await headwords("computers")).toContain("電腦 diànnǎo");

    expect(await headwords("telev")).toContain("電視 diànshì");
  });

  test("Latin input is tried as both pinyin and English", async () => {
    const found = await searchDictionary(db, "he");

    expect(
      found.map(
        ({ entry, match }) =>
          `${entry.traditional} ${entry.reading.pinyin} ${match}`
      )
    ).toEqual(["喝 hē pinyin", "喝 hè pinyin", "他 tā meaning"]);

    expect(await first("water")).toBe("水 shuǐ");
  });

  test("entries carry their classifiers", async () => {
    const [cup] = await searchDictionary(db, "杯子");

    expect(
      cup?.entry.classifiers.map(
        ({ traditional, reading }) => `${traditional} ${reading.pinyin}`
      )
    ).toEqual(["個 gè", "隻 zhī"]);
  });
});

describe("searchDictionary with nothing to search", () => {
  test("blank input or only punctuation gives no results", async () => {
    expect(await searchDictionary(db, "  ")).toEqual([]);

    expect(await searchDictionary(db, "?!")).toEqual([]);
  });
});
