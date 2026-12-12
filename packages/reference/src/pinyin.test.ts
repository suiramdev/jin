import { describe, expect, test } from "bun:test";

import {
  normalizeReading,
  parsePinyinQuery,
  readingKeys,
  toMarks,
} from "./pinyin";

describe("toMarks", () => {
  test.each([
    ["dian4 hua4", "diànhuà"],
    ["Xi1 an1", "Xī'ān"],
    ["Chang2 Jiang1", "Cháng Jiāng"],
    ["lu:4 shi1", "lǜshī"],
    ["xiong2", "xióng"],
    ["gui4", "guì"],
    ["liu2", "liú"],
    ["Ou1 zhou1", "Ōuzhōu"],
    ["dian3 xin5", "diǎnxin"],
    ["san1 D da3 yin4", "sān D dǎyìn"],
    ["Ma3 ke4 · Tu3 wen1", "Mǎkè · Tǔwēn"],
  ])("%s is written %s", (numbered, marked) => {
    expect(toMarks(numbered)).toBe(marked);
  });
});

describe("normalizeReading", () => {
  test("splits syllables CC-CEDICT runs together", () => {
    expect(normalizeReading("xia4hai2")).toBe("xia4 hai2");
  });
});

describe("readingKeys", () => {
  test("gives a toneless key, with ü as u, and a tone-marked one", () => {
    expect(readingKeys("lu:4 shi1")).toEqual({ key: "lushi", marked: "lǜshī" });
  });
});

describe("parsePinyinQuery", () => {
  test("without tones, matches on the toneless key only", () => {
    expect(parsePinyinQuery("dian")).toEqual({ key: "dian", tones: null });
  });

  test("tone marks and tone numbers give the same query", () => {
    expect(parsePinyinQuery("diàn")).toEqual(parsePinyinQuery("dian4"));

    expect(parsePinyinQuery("Diàn Huà")).toEqual(parsePinyinQuery("dian4hua4"));
  });

  test("a tone number marks the syllable before it", () => {
    expect(parsePinyinQuery("dianhua4")?.tones).toBe(
      "d[iīíǐì][aāáǎà]nh[uūúǔùüǖǘǚǜ]à*"
    );
  });

  test("v and ü are read as u in the key", () => {
    expect(parsePinyinQuery("lv")?.key).toBe("lu");

    expect(parsePinyinQuery("nü3")).toEqual({ key: "nu", tones: "nǚ*" });
  });

  test("input that cannot be pinyin gives null", () => {
    expect(parsePinyinQuery("e-mail")).toBeNull();

    expect(parsePinyinQuery("電")).toBeNull();
  });
});
