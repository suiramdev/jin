import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { font } from "./foundations/font";
import { color, fontSize } from "./foundations/tokens";

export interface LargeTitleHeaderProps {
  title: string;
  /** IconButtons on the right. */
  trailing?: ReactNode;
}

/** The top of a tab's root screen: the large rounded title under the status bar, with toolbar buttons. */
export const LargeTitleHeader = ({
  title,
  trailing,
}: LargeTitleHeaderProps) => {
  const { top } = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: top + 2 }]}>
      <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 52,
    paddingRight: 16,
    paddingBottom: 10,
    paddingLeft: 20,
  },
  title: {
    ...font.rounded("900"),
    flexShrink: 1,
    fontSize: fontSize.largeTitle,
    letterSpacing: fontSize.largeTitle * -0.01,
    color: color.ink,
  },
  trailing: { flexDirection: "row", gap: 10 },
});
