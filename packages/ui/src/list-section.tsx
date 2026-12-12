import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { font } from "./foundations/font";
import { color, fontSize, radius } from "./foundations/tokens";

export interface ListSectionProps {
  /** SettingRows, ListButtons or other rows. */
  children: ReactNode;
  /** A grey note under the rows. */
  footer?: string;
}

/** The inset grouped container for rows, with an optional footer. Put a SectionHeader above it. */
export const ListSection = ({ children, footer }: ListSectionProps) => (
  <View style={styles.section}>
    <View style={styles.rows}>{children}</View>
    {footer ? <Text style={styles.footer}>{footer}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  section: { marginHorizontal: 16 },
  rows: {
    borderRadius: radius.field,
    overflow: "hidden",
    backgroundColor: color.ground,
  },
  footer: {
    ...font.text("400"),
    marginTop: 6,
    marginHorizontal: 16,
    fontSize: fontSize.footnote,
    lineHeight: fontSize.footnote * 1.35,
    color: color.inkSecondary,
  },
});
