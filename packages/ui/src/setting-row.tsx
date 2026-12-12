import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { font } from "./foundations/font";
import { RowDivider } from "./foundations/row-divider";
import { SymbolIcon } from "./foundations/symbol-icon";
import { color, fontSize } from "./foundations/tokens";
import { Switch } from "./switch";

export interface SettingRowProps {
  label: string;
  /** The current value, in grey. */
  value?: string;
  /** An IconTile, size sm. */
  icon?: ReactNode;
  /** chevron opens a picker, on and off show a Switch, none shows nothing. */
  trailing?: "chevron" | "on" | "off" | "none";
  /** The inset hairline above the row: off for a section's first row. */
  divider?: boolean;
  disabled?: boolean;
  /** For chevron rows. */
  onPress?: () => void;
  /** For on and off rows: tapping the row or the switch flips it. */
  onToggle?: (on: boolean) => void;
}

const roleOf = (toggles: boolean, press: (() => void) | undefined) => {
  if (toggles) {
    return "switch";
  }

  return press ? "button" : "text";
};

/** One setting inside a ListSection. Pressed rows get a grey highlight. */
export const SettingRow = ({
  label,
  value,
  icon,
  trailing = "chevron",
  divider = true,
  disabled = false,
  onPress,
  onToggle,
}: SettingRowProps) => {
  const toggles = trailing === "on" || trailing === "off";
  const press = toggles ? () => onToggle?.(trailing === "off") : onPress;

  return (
    <Pressable
      accessibilityRole={roleOf(toggles, press)}
      accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined}
      accessibilityState={{
        disabled,
        checked: toggles ? trailing === "on" : undefined,
      }}
      disabled={disabled || !press}
      onPress={press}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {divider ? <RowDivider inset={icon ? 58 : 16} /> : null}
      {icon}
      <Text style={styles.label}>{label}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {trailing === "chevron" ? (
        <SymbolIcon name="chevron.right" size={14} color={color.inkTertiary} />
      ) : null}
      {toggles ? (
        <Switch
          on={trailing === "on"}
          onValueChange={(on) => onToggle?.(on)}
          accessibilityLabel={label}
          disabled={disabled}
        />
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingVertical: 7,
    paddingHorizontal: 16,
    backgroundColor: color.ground,
  },
  pressed: { backgroundColor: color.separator },
  disabled: { opacity: 0.4 },
  label: {
    ...font.text("400"),
    flex: 1,
    fontSize: fontSize.body,
    color: color.ink,
  },
  value: {
    ...font.text("400"),
    flexShrink: 1,
    fontSize: fontSize.body,
    color: color.inkSecondary,
    textAlign: "right",
  },
});
