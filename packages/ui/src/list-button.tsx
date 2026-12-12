import { Pressable, StyleSheet, Text } from "react-native";

import { font } from "./foundations/font";
import { RowDivider } from "./foundations/row-divider";
import { color, fontSize } from "./foundations/tokens";

export interface ListButtonProps {
  label: string;
  onPress: () => void;
  /** blue for an action, accent for a destructive one (Sign out, Delete account). */
  tone?: "blue" | "accent";
  /** center for a lone action. */
  align?: "leading" | "center";
  /** The inset hairline above the row: off for a section's first row. */
  divider?: boolean;
}

/** A tappable action inside a ListSection. */
export const ListButton = ({
  label,
  onPress,
  tone = "blue",
  align = "leading",
  divider = true,
}: ListButtonProps) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [
      styles.row,
      align === "center" && styles.center,
      pressed && styles.pressed,
    ]}
  >
    {divider ? <RowDivider inset={16} /> : null}
    <Text style={[styles.label, { color: color[tone] }]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: 16,
    backgroundColor: color.ground,
  },
  center: { justifyContent: "center" },
  pressed: { backgroundColor: color.separator },
  label: { ...font.text("400"), fontSize: fontSize.body },
});
