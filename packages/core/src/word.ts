import { numberedPinyin } from "./pinyin";

/** Where a word came from: an import, the learner typing it (#7), or a practice suggestion (#13). */
export const WORD_ORIGINS = ["import", "manual", "suggestion"] as const;

export type WordOrigin = (typeof WORD_ORIGINS)[number];

/** Characters in NFC, without whitespace. */
export const normalizeCharacters = (characters: string) =>
  characters.normalize("NFC").replaceAll(/\s/gu, "");

/**
 * A word is its characters plus its reading, so 長 cháng and 長 zhǎng are two words. Two words with
 * the same key are the same word, and merge into one (ADR 0003).
 */
export const wordKey = (word: { characters: string; reading: string }) =>
  `${normalizeCharacters(word.characters)} ${numberedPinyin(word.reading)}`;
