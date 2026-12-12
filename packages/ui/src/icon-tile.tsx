import { View } from "react-native";

import type { Hue } from "./foundations/from-doop";
import { SymbolIcon } from "./foundations/symbol-icon";
import type { SymbolName } from "./foundations/symbol-icon";
import { color, hue } from "./foundations/tokens";

const SIZE = {
  sm: { box: 30, corner: 8, icon: 18 },
  md: { box: 36, corner: 10, icon: 20 },
  lg: { box: 44, corner: 12, icon: 24 },
  xl: { box: 76, corner: 22, icon: 38 },
} as const;

export interface IconTileProps {
  symbol: SymbolName;
  tone?: Hue | "neutral";
  /** sm 30 for list rows, md 36 for exercise cards, lg 44 for source cards, xl 76 for empty states. */
  size?: keyof typeof SIZE;
  /** solid: a coloured tile with a white symbol. tint: a pale tile with a coloured symbol. */
  fill?: "solid" | "tint";
}

const NEUTRAL = {
  solid: color.inkTertiary,
  tint: color.grouped,
  symbol: color.inkSecondary,
};

/** A rounded square holding one SF Symbol: the leading icon of rows, cards and empty states. */
export const IconTile = ({
  symbol,
  tone = "accent",
  size = "sm",
  fill = "solid",
}: IconTileProps) => {
  const { box, corner, icon } = SIZE[size];

  const colors =
    tone === "neutral" ? NEUTRAL : { ...hue[tone], symbol: hue[tone].solid };

  return (
    <View
      style={{
        width: box,
        height: box,
        borderRadius: corner,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: fill === "solid" ? colors.solid : colors.tint,
      }}
    >
      <SymbolIcon
        name={symbol}
        size={icon}
        color={fill === "solid" ? color.ground : colors.symbol}
      />
    </View>
  );
};
