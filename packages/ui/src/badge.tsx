import { StyleSheet, Text } from "react-native";

import { font } from "./foundations/font";
import { color, hue } from "./foundations/tokens";

export interface BadgeProps {
  label: string;
  tone?: "accent" | "blue" | "gold" | "jade" | "violet" | "neutral";
  /** solid: filled. tint: pale. */
  kind?: "solid" | "tint";
}

const NEUTRAL = {
  solid: color.inkSecondary,
  tint: color.grouped,
  edge: color.inkSecondary,
};

/** A tiny capitalised label or count on top of something: NEW on a tile, a due count. */
export const Badge = ({ label, tone = "gold", kind = "solid" }: BadgeProps) => {
  const colors = tone === "neutral" ? NEUTRAL : hue[tone];

  return (
    <Text
      style={[
        styles.badge,
        kind === "solid"
          ? { backgroundColor: colors.solid, color: color.ground }
          : { backgroundColor: colors.tint, color: colors.edge },
      ]}
    >
      {label}
    </Text>
  );
};

const styles = StyleSheet.create({
  badge: {
    ...font.rounded("800"),
    alignSelf: "flex-start",
    height: 18,
    lineHeight: 18,
    paddingHorizontal: 6,
    borderRadius: 6,
    overflow: "hidden",
    fontSize: 10,
    textTransform: "uppercase",
  },
});
