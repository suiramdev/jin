import { Pressable, StyleSheet } from "react-native";

import { SymbolIcon } from "./foundations/symbol-icon";
import type { SymbolName } from "./foundations/symbol-icon";
import { color } from "./foundations/tokens";

export interface IconButtonProps {
  symbol: SymbolName;
  /** Says what the button does, since it shows only a symbol. */
  accessibilityLabel: string;
  /** Leave it out while the action is not built yet, with `disabled`. */
  onPress?: () => void;
  /** tint: pale vermilion. solid: filled vermilion, for the screen's main add action. */
  fill?: "tint" | "solid";
  disabled?: boolean;
}

/** A round toolbar button with one SF Symbol. Shrinks when pressed. */
export const IconButton = ({
  symbol,
  accessibilityLabel,
  onPress,
  fill = "tint",
  disabled = false,
}: IconButtonProps) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    hitSlop={4}
    style={({ pressed }) => [
      styles.button,
      fill === "solid" ? styles.solid : styles.tint,
      pressed && styles.pressed,
      disabled && styles.disabled,
    ]}
  >
    <SymbolIcon
      name={symbol}
      size={20}
      color={fill === "solid" ? color.ground : color.accent}
    />
  </Pressable>
);

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  tint: { backgroundColor: color.accentTint },
  solid: { backgroundColor: color.accent },
  pressed: { transform: [{ scale: 0.9 }] },
  disabled: { opacity: 0.35 },
});
