import { StyleSheet, Text } from "react-native";

import { font } from "./foundations/font";
import { color, fontSize, hue, radius } from "./foundations/tokens";

export interface TagProps {
  label: string;
  tone?: "accent" | "blue" | "gold" | "jade" | "violet" | "neutral";
  /** hanzi sets the label in the Chinese face. */
  script?: "hanzi" | "latin";
}

const inkOf = (tone: NonNullable<TagProps["tone"]>) => {
  if (tone === "neutral") {
    return { tint: color.grouped, ink: color.inkSecondary };
  }

  return {
    tint: hue[tone].tint,
    ink: tone === "accent" ? hue.accent.solid : hue[tone].edge,
  };
};

/** A pale chip naming a word or a category. Not tappable. */
export const Tag = ({ label, tone = "accent", script = "hanzi" }: TagProps) => {
  const { tint, ink } = inkOf(tone);

  return (
    <Text
      style={[
        styles.tag,
        script === "hanzi" ? styles.hanzi : styles.latin,
        { backgroundColor: tint, color: ink },
      ]}
    >
      {label}
    </Text>
  );
};

const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start",
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: radius.tile,
    overflow: "hidden",
  },
  hanzi: {
    ...font.hanzi("700"),
    fontSize: fontSize.callout,
    lineHeight: fontSize.callout * 1.3,
  },
  latin: { ...font.text("600"), fontSize: fontSize.footnote },
});
