import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { font } from "./foundations/font";
import { color, fontSize } from "./foundations/tokens";

export interface EmptyStateProps {
  title: string;
  /** One or two lines saying what to do. */
  body: string;
  /** An IconTile, size xl, fill tint: accent for an error, gold for offline, jade for done, neutral for empty. */
  icon: ReactNode;
  /** Buttons, stacked 12pt apart. */
  actions?: ReactNode;
}

/** A centred message for an empty or failed screen. */
export const EmptyState = ({ title, body, icon, actions }: EmptyStateProps) => (
  <View style={styles.state}>
    {icon}
    <Text accessibilityRole="header" style={styles.title}>
      {title}
    </Text>
    <Text style={styles.body}>{body}</Text>
    {actions ? <View style={styles.actions}>{actions}</View> : null}
  </View>
);

const styles = StyleSheet.create({
  state: { alignItems: "center", paddingHorizontal: 28 },
  title: {
    ...font.rounded("900"),
    marginTop: 18,
    fontSize: fontSize.title2,
    color: color.ink,
    textAlign: "center",
  },
  body: {
    ...font.text("400"),
    maxWidth: 300,
    marginTop: 8,
    fontSize: fontSize.body,
    lineHeight: Math.round(fontSize.body * 1.45),
    color: color.inkSecondary,
    textAlign: "center",
  },
  actions: { alignSelf: "stretch", gap: 12, marginTop: 26 },
});
