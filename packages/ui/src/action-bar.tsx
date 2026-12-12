import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { color } from "./foundations/tokens";

export interface ActionBarProps {
  /** Buttons, stacked 12pt apart. */
  children: ReactNode;
  /** The top hairline, for content that scrolls under the bar. */
  border?: boolean;
}

/** Pins a screen's main actions above the home indicator, on screens without a tab bar. */
export const ActionBar = ({ children, border = true }: ActionBarProps) => {
  const { bottom } = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        border ? styles.border : styles.borderless,
        { paddingBottom: Math.max(bottom, 16) },
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    gap: 12,
    paddingHorizontal: 20,
    backgroundColor: color.ground,
    borderTopWidth: 2,
  },
  border: { paddingTop: 16, borderTopColor: color.separator },
  borderless: { paddingTop: 12, borderTopColor: "transparent" },
});
