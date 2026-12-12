import { Switch as NativeSwitch } from "react-native";

import { color } from "./foundations/tokens";

export interface SwitchProps {
  on: boolean;
  onValueChange: (on: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  size?: "regular" | "small";
}

/** The iOS on/off switch, jade when on. */
export const Switch = ({
  on,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  size = "regular",
}: SwitchProps) => (
  <NativeSwitch
    value={on}
    onValueChange={onValueChange}
    accessibilityLabel={accessibilityLabel}
    disabled={disabled}
    trackColor={{ false: color.hairline, true: color.jade }}
    ios_backgroundColor={color.hairline}
    thumbColor={color.ground}
    style={[
      size === "small" && { transform: [{ scale: 0.7 }] },
      disabled && { opacity: 0.4 },
    ]}
  />
);
