const TONE_MARKS: Readonly<Record<string, string>> = {
  "̄": "1",
  "́": "2",
  "̌": "3",
  "̀": "4",
};

const NEUTRAL_TONES = new Set(["0", "5"]);

const SEPARATORS = new Set([" ", "'", "’", "-", "\t", "\n"]);

const isVowel = (char: string | undefined) =>
  char !== undefined && "aeiouv".includes(char);

const codaAt = (text: string, index: number) => {
  if (text.startsWith("ng", index) && !isVowel(text[index + 2])) {
    return "ng";
  }

  const char = text[index];

  return (char === "n" || char === "r") && !isVowel(text[index + 1])
    ? char
    : "";
};

/**
 * Pinyin as numbered syllables, in lower case, without spaces: `Cháng` and `chang2` both give
 * `chang2`, `lǜ` and `lu:4` give `lv4`. The neutral tone has no number, so `dōngxi` and
 * `dong1xi5` both give `dong1xi`, which stays distinct from `dōngxī` (`dong1xi1`).
 */
export const numberedPinyin = (reading: string) => {
  const text = reading
    .normalize("NFD")
    .toLowerCase()
    .replaceAll("ü", "v")
    .replaceAll("u:", "v");

  let numbered = "";
  let index = 0;

  while (index < text.length) {
    const char = text[index] ?? "";
    const tone = TONE_MARKS[char];

    index += 1;

    if (tone) {
      const vowel = isVowel(text[index]) ? (text[index] ?? "") : "";
      const coda = codaAt(text, index + vowel.length);

      numbered += `${vowel}${coda}${tone}`;

      index += vowel.length + coda.length;
    } else if (!SEPARATORS.has(char) && !NEUTRAL_TONES.has(char)) {
      numbered += char;
    }
  }

  return numbered;
};
