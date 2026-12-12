import { describe, expect, test } from "bun:test";

import { numberedPinyin } from "./pinyin";
import { normalizeCharacters, wordKey } from "./word";

describe("numberedPinyin", () => {
  test.each([
    ["cháng", "chang2"],
    ["zhǎng", "zhang3"],
    ["Chang2", "chang2"],
    ["nǐ hǎo", "ni3hao3"],
    ["nǐhǎo", "ni3hao3"],
    ["xiǎo", "xiao3"],
    ["guì", "gui4"],
    ["jiǔ", "jiu3"],
    ["lèsè", "le4se4"],
    ["lǜ", "lv4"],
    ["lu:4", "lv4"],
    ["lü4", "lv4"],
    ["nǚrén", "nv3ren2"],
    ["èr", "er4"],
    ["nǚ'ér", "nv3er2"],
    ["huār", "hua1r"],
    ["hua1 r5", "hua1r"],
    ["zhèr", "zhe4r"],
    ["yìdiǎnr", "yi4dian3r"],
    ["Xī'ān", "xi1an1"],
    ["péngyou", "peng2you"],
    ["fēngān", "fen1gan1"],
    ["xiānsheng", "xian1sheng"],
  ])("%s → %s", (reading, numbered) => {
    expect(numberedPinyin(reading)).toBe(numbered);
  });

  test("the neutral tone has no number, so 東西 keeps its two readings apart", () => {
    expect(numberedPinyin("dōngxi")).toBe(numberedPinyin("dong1 xi5"));
    expect(numberedPinyin("dong1xi0")).toBe(numberedPinyin("dōngxi"));
    expect(numberedPinyin("dōngxi")).not.toBe(numberedPinyin("dōngxī"));
  });
});

describe("wordKey", () => {
  test("the same characters and reading, however written, are the same word", () => {
    expect(wordKey({ characters: " 長 ", reading: "Cháng" })).toBe(
      wordKey({ characters: "長", reading: "chang2" })
    );
  });

  test("the same characters with another reading are another word", () => {
    expect(wordKey({ characters: "長", reading: "cháng" })).not.toBe(
      wordKey({ characters: "長", reading: "zhǎng" })
    );
  });

  test("characters are compared in NFC, without whitespace", () => {
    expect(normalizeCharacters("菜 單")).toBe("菜單");
    expect(normalizeCharacters("é")).toBe("é");
  });
});
