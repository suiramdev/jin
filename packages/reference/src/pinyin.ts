const MARKS: Record<string, string> = {
  a: "āáǎà",
  e: "ēéěè",
  i: "īíǐì",
  o: "ōóǒò",
  u: "ūúǔù",
  ü: "ǖǘǚǜ",
  A: "ĀÁǍÀ",
  E: "ĒÉĚÈ",
  O: "ŌÓǑÒ",
};

const UNMARKED = new Map(
  Object.entries(MARKS).flatMap(([vowel, marked]) =>
    [...marked].map((mark) => [mark, vowel] as const)
  )
);

const TONE_OF = new Map(
  Object.values(MARKS).flatMap((marked) =>
    [...marked].map((mark, index) => [mark, index + 1] as const)
  )
);

const VOWEL = /[aeiouüAEOU]/u;
const SYLLABLE = /^(?<letters>[A-Za-zü:]+)(?<tone>[1-5])$/u;
const TOKEN = /[A-Za-zü:]+[1-5]|\S+/gu;
const STARTS_WITH_AEO = /^[aeoAEO]/u;
const CAPITAL = /^[A-Z]/u;

const withUmlaut = (letters: string) =>
  letters.replaceAll("u:", "ü").replaceAll("U:", "Ü").replaceAll("v", "ü");

const markIndex = (letters: string) => {
  const lower = letters.toLowerCase();

  for (const vowel of ["a", "e"]) {
    if (lower.includes(vowel)) {
      return lower.indexOf(vowel);
    }
  }

  if (lower.includes("ou")) {
    return lower.indexOf("ou");
  }

  return [...letters].findLastIndex((letter) => VOWEL.test(letter));
};

const LAST_VOWELS = /[aeiouüAEOU]+[^aeiouüAEOU]*$/u;

const placeMark = (letters: string, tone: number) => {
  const final = LAST_VOWELS.exec(letters);
  const chars = [...letters];

  if (!final) {
    return letters;
  }

  const index = final.index + markIndex(final[0]);
  const vowel = chars[index];
  const marked = vowel === undefined ? undefined : MARKS[vowel]?.[tone - 1];

  if (marked === undefined) {
    return letters;
  }

  chars[index] = marked;

  return chars.join("");
};

const tokens = (reading: string) => reading.match(TOKEN) ?? [];

/** Numbered pinyin with one space between syllables: "xia4hai2" becomes "xia4 hai2". */
export const normalizeReading = (reading: string) => tokens(reading).join(" ");

const syllableWithMark = (token: string) => {
  const match = SYLLABLE.exec(token);

  if (!match) {
    return null;
  }

  const { letters = "", tone = "5" } = match.groups ?? {};

  return placeMark(withUmlaut(letters), Number(tone));
};

/**
 * Tone-marked pinyin for display, syllables of a word written together: "dian4 hua4" is
 * "diànhuà", "Xi1 an1" is "Xī'ān"; each capitalised word of a name stands apart ("Cháng Jiāng"). Tokens that are not syllables stay apart: "san1 D da3 yin4" is
 * "sān D dǎyìn".
 */
export const toMarks = (reading: string) => {
  let written = "";
  let previousWasSyllable = false;

  for (const token of tokens(reading)) {
    const syllable = syllableWithMark(token);

    if (syllable === null) {
      written += `${written ? " " : ""}${token}`;

      previousWasSyllable = false;
    } else if (previousWasSyllable && !CAPITAL.test(token)) {
      written += `${STARTS_WITH_AEO.test(token) ? "'" : ""}${syllable}`;
    } else {
      written += `${written ? " " : ""}${syllable}`;

      previousWasSyllable = true;
    }
  }

  return written;
};

const stripMarks = (text: string) =>
  [...text].map((char) => UNMARKED.get(char) ?? char).join("");

/** The toneless search key: lower case, ü as u, letters and digits only. "Lu:4 shi1" is "lushi". */
export const toneless = (marked: string) =>
  stripMarks(marked.normalize("NFC").toLowerCase())
    .replaceAll("ü", "u")
    .replaceAll(/[^a-z0-9]/gu, "");

export const readingKeys = (reading: string) => {
  const marked = toMarks(reading).toLowerCase().replaceAll(/[\s']/gu, "");

  return { key: toneless(marked), marked };
};

const ANY_TONE: Record<string, string> = {
  a: "aāáǎà",
  e: "eēéěè",
  i: "iīíǐì",
  o: "oōóǒò",
  u: "uūúǔùüǖǘǚǜ",
  ü: "üǖǘǚǜ",
};

const VOWEL_CLUSTER = /[aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+/gu;

const anyTone = (char: string) => {
  const any = ANY_TONE[char];

  return any ? `[${any}]` : char;
};

const asTyped = (char: string) => {
  const tone = TONE_OF.get(char);

  if ((UNMARKED.get(char) ?? char) !== "u") {
    return char;
  }

  return tone === undefined ? "[uü]" : `[${char}${MARKS.ü?.[tone - 1] ?? ""}]`;
};

const tonePattern = (spelled: string) => {
  const pattern = spelled.replaceAll(VOWEL_CLUSTER, (cluster) => {
    const chars = [...cluster];
    const toned = chars.some((char) => TONE_OF.has(char));

    return chars.map(toned ? asTyped : anyTone).join("");
  });

  return `${pattern}*`;
};

const TONED_RUN = /[a-zü:]+[1-5]/gu;
const PINYIN_INPUT = /^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ1-5\s':]+$/u;

export interface PinyinQuery {
  /** Toneless key, matched as a prefix. */
  key: string;
  /** A GLOB over the tone-marked reading, when the query gives at least one tone. */
  tones: string | null;
}

/**
 * Reads what the learner typed as pinyin: "dian", "diàn", "dian4", "dian4hua" or "lv". A tone number
 * marks the syllable before it, so "xian1" is xiān, never Xī'ān; a syllable without a tone matches
 * every tone. Returns null for input that cannot be pinyin.
 */
export const parsePinyinQuery = (input: string) => {
  const text = input.normalize("NFC").toLowerCase().trim();

  if (!PINYIN_INPUT.test(text)) {
    return null;
  }

  const marked = text
    .replaceAll(/[\s']/gu, "")
    .replaceAll(TONED_RUN, (run) =>
      placeMark(withUmlaut(run.slice(0, -1)), Number(run.at(-1)))
    )
    .replaceAll(/[1-5]/gu, "");

  const spelled = withUmlaut(marked);
  const key = toneless(spelled);

  if (!key) {
    return null;
  }

  const hasTone = [...spelled].some((char) => TONE_OF.has(char));

  return {
    key,
    tones: hasTone ? tonePattern(spelled) : null,
  };
};
