import { normalizeReading } from "./pinyin";

/** A measure word CC-CEDICT gives for an entry ("CL:個|个[ge4]"). */
export interface Classifier {
  traditional: string;
  simplified: string;
  reading: string;
}

/** One dictionary entry: characters and one reading. */
export interface CedictEntry {
  traditional: string;
  simplified: string;
  /** Numbered pinyin, in the Taiwan reading where CC-CEDICT gives one ("Taiwan pr."). */
  reading: string;
  /** CC-CEDICT's own reading, when the Taiwan reading differs from it. */
  mainland: string | null;
  meanings: string[];
  classifiers: Classifier[];
}

const LINE =
  /^(?<traditional>\S+) (?<simplified>\S+) \[(?<reading>[^\]]*)\] \/(?<glosses>.*)\/\s*$/u;

const TAIWAN = /^Taiwan pr\. \[(?<reading>[^\]]+)\]$/u;
const CLASSIFIERS = /^CL:(?<list>.+)$/u;

const CLASSIFIER =
  /^(?<traditional>[^|[]+)(?:\|(?<simplified>[^[]+))?\[(?<reading>[^\]]+)\]$/u;

const parseClassifiers = (list: string) => {
  const parsed = list.split(",").map((item) => CLASSIFIER.exec(item)?.groups);

  if (parsed.some((groups) => groups === undefined)) {
    return null;
  }

  return parsed.map((groups) => ({
    traditional: groups?.traditional ?? "",
    simplified: groups?.simplified ?? groups?.traditional ?? "",
    reading: normalizeReading(groups?.reading ?? ""),
  }));
};

const sameReading = (left: string, right: string) =>
  left.toLowerCase() === right.toLowerCase();

/**
 * Parses one CC-CEDICT line. A gloss that is exactly "Taiwan pr. [...]" moves the entry to that
 * reading, keeping CC-CEDICT's as the mainland one; a "CL:" gloss becomes classifiers. A Taiwan
 * reading given for one sense only stays in that meaning. Comments and blank lines give null.
 */
export const parseLine = (line: string) => {
  const groups = LINE.exec(line)?.groups;

  if (!groups) {
    return null;
  }

  const source = normalizeReading(groups.reading ?? "");
  const meanings: string[] = [];
  const classifiers: Classifier[] = [];
  let taiwan: string | null = null;

  for (const gloss of (groups.glosses ?? "").split("/").filter(Boolean)) {
    const taiwanReading = TAIWAN.exec(gloss)?.groups?.reading;
    const list = CLASSIFIERS.exec(gloss)?.groups?.list;
    const parsed = list === undefined ? null : parseClassifiers(list);

    if (taiwanReading !== undefined) {
      taiwan = normalizeReading(taiwanReading);
    } else if (parsed) {
      classifiers.push(...parsed);
    } else {
      meanings.push(gloss);
    }
  }

  const moved = taiwan !== null && !sameReading(taiwan, source) ? taiwan : null;

  const entry: CedictEntry = {
    traditional: groups.traditional ?? "",
    simplified: groups.simplified ?? "",
    reading: moved ?? source,
    mainland: moved === null ? null : source,
    meanings,
    classifiers,
  };

  return entry;
};

const unique = <Item>(items: Item[], key: (item: Item) => string) => [
  ...new Map(items.map((item) => [key(item), item])).values(),
];

const isLowerCase = (reading: string) => reading === reading.toLowerCase();

const mergeInto = (kept: CedictEntry, entry: CedictEntry) => {
  const [first, second] =
    isLowerCase(entry.reading) && !isLowerCase(kept.reading)
      ? [entry, kept]
      : [kept, entry];

  return {
    ...first,
    mainland: first.mainland ?? second.mainland,
    meanings: unique(
      [...kept.meanings, ...entry.meanings],
      (meaning) => meaning
    ),
    classifiers: unique([...kept.classifiers, ...entry.classifiers], (item) =>
      JSON.stringify(item)
    ),
  };
};

/**
 * One entry per characters and reading. CC-CEDICT keeps a capitalised line for proper nouns
 * (長 Cháng, the surname, next to 長 cháng); they merge, as in the vocabulary bank, where the
 * reading is compared in lower case (ADR 0003).
 */
export const mergeReadings = (entries: Iterable<CedictEntry>) => {
  const merged = new Map<string, CedictEntry>();

  for (const entry of entries) {
    const key = `${entry.traditional}\t${entry.simplified}\t${entry.reading.toLowerCase()}`;
    const kept = merged.get(key);

    merged.set(key, kept ? mergeInto(kept, entry) : entry);
  }

  return [...merged.values()];
};

const LONGEST_COUNTED = 8;

/**
 * How many other headwords contain each headword (電 is in 電話, 電腦, 電視…), a stand-in for
 * frequency until frequency data ships. Counted on Traditional characters.
 */
export const popularity = (headwords: Iterable<string>) => {
  const counts = new Map<string, number>();

  for (const headword of new Set(headwords)) {
    const chars = [...headword];
    const seen = new Set<string>();

    for (let start = 0; start < chars.length; start += 1) {
      const end = Math.min(chars.length, start + LONGEST_COUNTED);

      for (let stop = start + 1; stop <= end; stop += 1) {
        const part = chars.slice(start, stop).join("");

        if (part !== headword && !seen.has(part)) {
          seen.add(part);

          counts.set(part, (counts.get(part) ?? 0) + 1);
        }
      }
    }
  }

  return counts;
};
