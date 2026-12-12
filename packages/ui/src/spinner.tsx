import { ActivityIndicator } from "react-native";

import { color } from "./foundations/tokens";

const TONE = {
  neutral: color.inkTertiary,
  accent: color.accent,
  white: color.ground,
} as const;

export interface SpinnerProps {
  size?: "sm" | "md";
  tone?: keyof typeof TONE;
}

/** A short wait inside a control (iOS's activity indicator). A full-screen wait is LogoWrite. */
export const Spinner = ({ size = "md", tone = "neutral" }: SpinnerProps) => (
  <ActivityIndicator
    size="small"
    color={TONE[tone]}
    style={size === "md" ? { transform: [{ scale: 1.1 }] } : undefined}
    accessibilityLabel="Loading"
  />
);
