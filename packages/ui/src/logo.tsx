import Svg, { G, Path } from "react-native-svg";

import { LOGO } from "./foundations/logo-strokes";
import { color } from "./foundations/tokens";

/** The logo's colours: ink by default, vermilion, or white on a coloured ground. */
export const LOGO_TONE = {
  ink: color.ink,
  accent: color.accent,
  white: color.ground,
} as const;

export interface LogoProps {
  tone?: keyof typeof LOGO_TONE;
  /** Width in points; the height follows the glyph. */
  size: number;
}

/** jin's logo: the rounded, hand-drawn 进. */
export const Logo = ({ tone = "ink", size }: LogoProps) => (
  <Svg
    width={size}
    height={size / LOGO.aspectRatio}
    viewBox={LOGO.viewBox}
    accessibilityRole="image"
    accessibilityLabel="jin"
  >
    <G transform={LOGO.transform} fill={LOGO_TONE[tone]}>
      <Path d={LOGO.path} />
    </G>
  </Svg>
);
