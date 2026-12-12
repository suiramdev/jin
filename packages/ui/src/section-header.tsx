import { Pressable, StyleSheet, Text, View } from "react-native";

import { font } from "./foundations/font";
import { color, fontSize } from "./foundations/tokens";

export interface SectionHeaderProps {
  title: string;
  /** caps: the grouped-list header above a ListSection. title: a bold heading for a block. */
  variant?: "caps" | "title";
  /** A trailing accent action, shown when set. */
  action?: string;
  onAction?: () => void;
}

/** Heads a block of content, in the screen's 16pt column. */
export const SectionHeader = ({
  title,
  variant = "caps",
  action,
  onAction,
}: SectionHeaderProps) => (
  <View style={[styles.row, variant === "caps" ? styles.caps : styles.block]}>
    <Text
      accessibilityRole="header"
      style={variant === "caps" ? styles.capsTitle : styles.blockTitle}
    >
      {title}
    </Text>
    {action ? (
      <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
        {({ pressed }) => (
          <Text style={[styles.action, pressed && styles.pressed]}>
            {action}
          </Text>
        )}
      </Pressable>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
  },
  caps: { paddingHorizontal: 16, paddingBottom: 6 },
  block: { paddingBottom: 10 },
  capsTitle: {
    ...font.text("400"),
    fontSize: fontSize.footnote,
    color: color.inkSecondary,
    textTransform: "uppercase",
  },
  blockTitle: {
    ...font.rounded("900"),
    fontSize: fontSize.title3,
    color: color.ink,
  },
  action: {
    ...font.rounded("800"),
    fontSize: fontSize.subheadline,
    color: color.accent,
  },
  pressed: { opacity: 0.5 },
});
