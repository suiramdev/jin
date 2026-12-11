import type { Gap } from "./gaps";

const TEMPLATE_HEADING = /^#{1,6}[ \t]+(?<title>.+?)(?:[ \t]+#+)?[ \t]*$/gmu;
const LINK_DEFINITION = /^\[[^\]]+\]:\s*#\S*\s*$/gmu;
const HTML_COMMENT = /<!--[\s\S]*?-->/gu;
const WHITESPACE_RUN = /\s+/gu;

const normaliseSection = (text: string) =>
  text
    .replaceAll(HTML_COMMENT, "")
    .replaceAll(LINK_DEFINITION, "")
    .replaceAll(WHITESPACE_RUN, " ")
    .trim();

const FENCED_BLOCK = /^(?<fence>```|~~~)[\s\S]*?^\k<fence>[^\n]*$/gmu;

const NON_NEWLINE = /[^\n]/gu;

const blankFences = (markdown: string) =>
  markdown.replaceAll(FENCED_BLOCK, (block) =>
    block.replaceAll(NON_NEWLINE, (character) => " ".repeat(character.length))
  );

const splitSections = (
  markdown: string,
  titles: ReadonlySet<string> | null
) => {
  const sections = new Map<string, string>();

  const headings = [...blankFences(markdown).matchAll(TEMPLATE_HEADING)].filter(
    (heading) =>
      titles === null || titles.has(heading.groups?.title?.trim() ?? "")
  );

  for (const [index, heading] of headings.entries()) {
    const start = (heading.index ?? 0) + heading[0].length;
    const end = headings[index + 1]?.index ?? markdown.length;
    const title = heading.groups?.title?.trim() ?? "";

    sections.set(title, normaliseSection(markdown.slice(start, end)));
  }

  return sections;
};

export const sectionGapText = (title: string) => `Fill the ${title} section.`;

const OPTIONAL_SECTIONS: ReadonlySet<string> = new Set(["Evidence"]);

export const templateGaps = (template: string, body: string) => {
  const expected = splitSections(template, null);
  const written = splitSections(body, new Set(expected.keys()));

  return [...expected].flatMap(([title, placeholder]) => {
    if (OPTIONAL_SECTIONS.has(title)) {
      return [];
    }

    const text = written.get(title);
    const filled = text !== undefined && text !== "" && text !== placeholder;

    return filled
      ? []
      : [{ owner: "author" as const, text: sectionGapText(title) }];
  });
};

const STILL_TO_DEFINE_TITLE = "still to define";
const UNCHECKED_ITEM = /^[ \t]*[-*+][ \t]+\[ \][ \t]*(?<text>\S.*)$/u;
const ANY_CHECKBOX = /^[ \t]*[-*+][ \t]+\[[ xX]\]/u;

const NOTHING_LEFT: ReadonlySet<string> = new Set([
  "",
  "-",
  "_no response_",
  "n/a",
  "nothing",
  "nothing left",
  "none",
]);

export const STILL_TO_DEFINE_GAP_TEXT =
  "Settle the open items under Still to define, and tick or remove each one.";

export const openItemsToDefine = (body: string) => {
  const blanked = blankFences(body);

  const raw = [...blanked.matchAll(TEMPLATE_HEADING)].find(
    (heading) =>
      heading.groups?.title?.trim().toLowerCase() === STILL_TO_DEFINE_TITLE
  );

  if (raw === undefined) {
    return [];
  }

  const start = (raw.index ?? 0) + raw[0].length;
  const rest = blanked.slice(start);
  const next = rest.search(/^#{1,6}[ \t]+/mu);

  const section = (next === -1 ? rest : rest.slice(0, next))
    .replaceAll(HTML_COMMENT, "")
    .replaceAll(LINK_DEFINITION, "");

  const lines = section.split("\n").filter((line) => line.trim() !== "");

  const unchecked = lines.flatMap((line) => {
    const text = UNCHECKED_ITEM.exec(line)?.groups?.text?.trim();

    return text === undefined ? [] : [text];
  });

  if (unchecked.length > 0) {
    return unchecked;
  }

  const hasCheckboxes = lines.some((line) => ANY_CHECKBOX.test(line));
  const prose = lines.join(" ").replaceAll(WHITESPACE_RUN, " ").trim();

  return hasCheckboxes || NOTHING_LEFT.has(prose.toLowerCase()) ? [] : [prose];
};

export const stillToDefineGaps = (body: string) =>
  openItemsToDefine(body).length > 0
    ? ([
        { owner: "maintainer", text: STILL_TO_DEFINE_GAP_TEXT },
      ] satisfies Gap[])
    : [];
