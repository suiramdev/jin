import { parsePinyinQuery, toMarks } from "@jin/reference/pinyin";
import { z } from "zod";

import type { ReferenceDb, Row } from "./port";

/** A reading in numbered pinyin, as stored, and tone-marked, for display. */
export interface Reading {
  numbered: string;
  pinyin: string;
}

export interface DictionaryEntry {
  /** Row id in this build of the database. Ids change between builds: never store them. */
  id: number;
  traditional: string;
  simplified: string;
  /** The Taiwan reading where it differs from the mainland one (垃圾 lèsè). */
  reading: Reading;
  /** The mainland reading, when it differs (垃圾 lājī). */
  mainland: Reading | null;
  meanings: string[];
  classifiers: { traditional: string; simplified: string; reading: Reading }[];
}

/** What the input matched: the characters, a reading, or an English meaning. */
export type MatchKind = "characters" | "pinyin" | "meaning";

export interface DictionaryMatch {
  entry: DictionaryEntry;
  match: MatchKind;
}

const COLUMNS =
  "e.id, e.traditional, e.simplified, e.reading, e.mainland, e.meanings, e.classifiers";

const LAST_CODE_POINT = "\u{10FFFF}";
const CJK = /[\p{Script=Han}〇]/u;
const WORD = /[\p{L}\p{N}]+/gu;

const BY_CHARACTERS = `
SELECT ${COLUMNS}, (e.traditional = ?1 OR e.simplified = ?1) AS exact
FROM entry e
WHERE (e.traditional >= ?1 AND e.traditional < ?2) OR (e.simplified >= ?1 AND e.simplified < ?2)
ORDER BY exact DESC, e.popularity DESC, length(e.traditional), e.id
LIMIT ?3`;

const pinyinSql = (withTones: boolean) => `
SELECT ${COLUMNS}, MAX(r.key = ?1) AS exact, MIN(length(r.key)) AS length
FROM reading r JOIN entry e ON e.id = r.entry_id
WHERE r.key >= ?1 AND r.key < ?2 ${withTones ? "AND r.marked GLOB ?4" : ""}
GROUP BY e.id
ORDER BY exact DESC, e.popularity DESC, length, e.id
LIMIT ?3`;

const BY_MEANING = `
SELECT ${COLUMNS}, EXISTS (SELECT 1 FROM json_each(?2) WHERE instr(lower(e.meanings), value) > 0) AS exact
FROM meaning JOIN entry e ON e.id = meaning.rowid
WHERE meaning MATCH ?1
ORDER BY exact DESC, CASE WHEN exact THEN -e.popularity ELSE bm25(meaning) END, e.popularity DESC, e.id
LIMIT ?3`;

const reading = (numbered: string) => ({ numbered, pinyin: toMarks(numbered) });

const json = <Schema extends z.ZodType>(schema: Schema) =>
  z
    .string()
    .transform((value) => JSON.parse(value))
    .pipe(schema);

const EntryRow = z.object({
  id: z.coerce.number(),
  traditional: z.string(),
  simplified: z.string(),
  reading: z.string().transform(reading),
  mainland: z.string().transform(reading).nullable(),
  meanings: json(z.array(z.string())),
  classifiers: json(
    z.array(
      z.object({
        traditional: z.string(),
        simplified: z.string(),
        reading: z.string().transform(reading),
      })
    )
  ),
});

const Exact = z.object({ exact: z.coerce.number() });

interface Ranked {
  entry: DictionaryEntry;
  match: MatchKind;
  tier: number;
}

const ranked = (
  rows: Row[],
  match: MatchKind,
  tiers: { exact: number; other: number }
) =>
  rows.map((row) => {
    const entry: DictionaryEntry = EntryRow.parse(row);
    const { exact } = Exact.parse(row);

    return {
      entry,
      match,
      tier: exact ? tiers.exact : tiers.other,
    } satisfies Ranked;
  });

const byCharacters = async (db: ReferenceDb, input: string, limit: number) =>
  ranked(
    await db.query(BY_CHARACTERS, [input, `${input}${LAST_CODE_POINT}`, limit]),
    "characters",
    { exact: 0, other: 1 }
  );

const byPinyin = async (db: ReferenceDb, input: string, limit: number) => {
  const query = parsePinyinQuery(input);

  if (!query) {
    return [];
  }

  const params = [query.key, `${query.key}{`, limit];

  const rows = await db.query(
    pinyinSql(query.tones !== null),
    query.tones === null ? params : [...params, query.tones]
  );

  return ranked(rows, "pinyin", { exact: 0, other: 2 });
};

const byMeaning = async (db: ReferenceDb, input: string, limit: number) => {
  const words = input.toLowerCase().match(WORD) ?? [];

  if (words.length === 0) {
    return [];
  }

  const match = words
    .map((word, index) => {
      const typing = index === words.length - 1 && word.length >= PREFIX_FROM;

      return `"${word}"${typing ? "*" : ""}`;
    })
    .join(" ");

  const rows = await db.query(BY_MEANING, [
    match,
    JSON.stringify(exactGlosses(words.join(" "))),
    limit,
  ]);

  return ranked(rows, "meaning", { exact: 1, other: 3 });
};

const PREFIX_FROM = 3;

const exactGlosses = (phrase: string) =>
  [phrase, `to ${phrase}`].flatMap((variant) => {
    const quoted = JSON.stringify(variant).slice(1, -1);

    return [`"${quoted}"`, `"${quoted};`, `; ${quoted}"`, `; ${quoted};`];
  });

const hasTone = (input: string) =>
  (parsePinyinQuery(input)?.tones ?? null) !== null;

/**
 * Searches the dictionary for what the learner typed: characters (Traditional or Simplified, as a
 * prefix), pinyin with tone marks, tone numbers or none ("dian" finds 點, 電 and 店), or English.
 * Latin input is tried as both pinyin and English. Order: exact characters or reading, then an exact
 * English meaning, then words that start with the input, then other English matches; more common
 * entries first within each.
 */
export const searchDictionary = async (
  db: ReferenceDb,
  input: string,
  limit = 20
) => {
  const trimmed = input.normalize("NFC").trim();

  if (!trimmed) {
    return [];
  }

  const found = CJK.test(trimmed)
    ? await byCharacters(db, trimmed, limit)
    : [
        ...(await byPinyin(db, trimmed, limit)),
        ...(hasTone(trimmed) ? [] : await byMeaning(db, trimmed, limit)),
      ];

  const best = new Map<number, DictionaryMatch>();

  for (const { entry, match } of found.toSorted(
    (left, right) => left.tier - right.tier
  )) {
    if (!best.has(entry.id)) {
      best.set(entry.id, { entry, match });
    }
  }

  return [...best.values()].slice(0, limit);
};
