import { Pressable, StyleSheet, Text } from "react-native";

import { font } from "./foundations/font";
import { SymbolIcon } from "./foundations/symbol-icon";
import type { SymbolName } from "./foundations/symbol-icon";
import { color, fontSize, hue, radius } from "./foundations/tokens";

export interface BannerProps {
  symbol: SymbolName;
  text: string;
  /** gold needs attention, blue informs, neutral is a quiet hint. */
  tone?: "gold" | "blue" | "neutral";
  onPress?: () => void;
}

const TONE = {
  gold: { background: hue.gold.tint, ink: hue.gold.edge },
  blue: { background: hue.blue.tint, ink: hue.blue.edge },
  neutral: { background: color.grouped, ink: color.inkSecondary },
} as const;

/** An inline notice above a list: an SF Symbol and one line. */
export const Banner = ({
  symbol,
  text,
  tone = "gold",
  onPress,
}: BannerProps) => {
  const { background, ink } = TONE[tone];

  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.banner, { backgroundColor: background }]}
    >
      <SymbolIcon name={symbol} size={20} color={ink} />
      <Text
        style={[
          styles.text,
          tone === "neutral" ? styles.quiet : styles.strong,
          { color: ink },
        ]}
      >
        {text}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.field,
  },
  text: {
    flexShrink: 1,
    fontSize: fontSize.subheadline,
    lineHeight: Math.round(fontSize.subheadline * 1.35),
  },
  strong: font.text("600"),
  quiet: font.text("500"),
});
