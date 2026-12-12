import doop from "./doop-tokens.json" with { type: "json" };
import { fromDoop } from "./from-doop";

const tokens = fromDoop(doop.tokens);

/**
 * Colours, from the Doop canvas `LpLvnKFGwB` (`doop-tokens.json` is its `get_tokens` export: to
 * update, export again and replace the file). One light theme.
 */
export const { color } = tokens;

/** Solid, darker edge and pale tint for each colour role, so a `tone` prop maps to its three colours. */
export const { hue } = tokens;

/** Corner radii in points: tile 8, field 12, button 16, card 18, pill 999. */
export const { radius } = tokens;

/** Spacing in points, keyed like the canvas: `space[4]` is `--spacing-4`, 16. */
export const { space } = tokens;

/** The iOS type scale in points, caption 12 to large title 34. */
export const { fontSize } = tokens;

/**
 * The font stacks the canvas draws with. The web uses them; iOS ships the system faces they stand
 * in for (`font.ts`).
 */
export const { fontFamily } = tokens;
