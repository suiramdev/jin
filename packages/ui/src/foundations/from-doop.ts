/** One design token as Doop exports it (`get_tokens` on canvas `LpLvnKFGwB`, format json). */
export interface DoopToken {
  name: string;
  type: string;
  value: string;
  description?: string;
}

const HUES = [
  "accent",
  "gold",
  "blue",
  "jade",
  "violet",
  "orange",
  "plum",
  "teal",
] as const;

const GROUPS = {
  color: {
    prefix: "--color-",
    names: [
      "ground",
      "grouped",
      "ink",
      "inkSecondary",
      "inkTertiary",
      "separator",
      "hairline",
      "scrim",
      "camera",
      "paper",
      "pen",
      "focus",
      ...HUES,
      ...HUES.map((hue) => `${hue}Edge` as const),
      ...HUES.map((hue) => `${hue}Tint` as const),
    ],
  },
  radius: {
    prefix: "--radius-",
    names: ["tile", "field", "button", "card", "pill"],
  },
  space: { prefix: "--spacing-", names: ["1", "2", "3", "4", "5", "6", "8"] },
  fontSize: {
    prefix: "--text-",
    names: [
      "caption",
      "footnote",
      "subheadline",
      "callout",
      "body",
      "title3",
      "title2",
      "title1",
      "largeTitle",
    ],
  },
  fontFamily: { prefix: "--font-", names: ["rounded", "text", "hanzi"] },
} as const;

/** A colour role with a solid colour, a darker edge and a pale tint. */
export type Hue = (typeof HUES)[number];

type Names<Group extends keyof typeof GROUPS> =
  (typeof GROUPS)[Group]["names"][number];

const camelCase = (kebab: string) =>
  kebab.replaceAll(/-(?<letter>[a-z0-9])/gu, (_, letter: string) =>
    letter.toUpperCase()
  );

const points = (token: DoopToken) => {
  const match = /^(?<points>\d+(?:\.\d+)?)px$/u.exec(token.value);

  if (!match?.groups?.points) {
    throw new Error(`${token.name} is not in px: ${token.value}`);
  }

  return Number(match.groups.points);
};

const read = <Group extends keyof typeof GROUPS, Value>(
  tokens: readonly DoopToken[],
  group: Group,
  convert: (token: DoopToken) => Value
) => {
  const { prefix, names } = GROUPS[group];

  const byName = new Map(
    tokens.flatMap((token) =>
      token.name.startsWith(prefix)
        ? [[camelCase(token.name.slice(prefix.length)), token] as const]
        : []
    )
  );

  const values = names.map((name: string) => {
    const token = byName.get(name);

    if (!token) {
      throw new Error(`The Doop export has no ${prefix}${name} token`);
    }

    return [name, convert(token)] as const;
  });

  // SAFETY: values holds one entry for every name of the group, each converted once.
  return Object.fromEntries(values) as Record<Names<Group>, Value>;
};

/**
 * Turns Doop's token export into values React Native takes: colours as CSS colour strings, radii,
 * spacing and font sizes as points, font families as their CSS stacks. Throws when the export
 * lacks a token jin reads, so a renamed token fails the tests rather than a screen. `read` counts
 * the tokens used, so a test can tell when the canvas gains one that jin ignores.
 */
export const fromDoop = (tokens: readonly DoopToken[]) => {
  const value = (token: DoopToken) => token.value;

  const color = read(tokens, "color", value);

  // SAFETY: the entries are built from HUES, one per hue.
  const hue = Object.fromEntries(
    HUES.map((name) => [
      name,
      {
        solid: color[name],
        edge: color[`${name}Edge`],
        tint: color[`${name}Tint`],
      },
    ])
  ) as Record<Hue, { solid: string; edge: string; tint: string }>;

  return {
    color,
    hue,
    radius: read(tokens, "radius", points),
    space: read(tokens, "space", points),
    fontSize: read(tokens, "fontSize", points),
    fontFamily: read(tokens, "fontFamily", value),
    read: Object.values(GROUPS).reduce(
      (count, group) => count + group.names.length,
      0
    ),
  };
};
