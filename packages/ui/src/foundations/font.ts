import type { TextStyle } from "react-native";

type RoundedWeight = "700" | "800" | "900";

type TextWeight = "400" | "500" | "600" | "700";

/**
 * jin's three faces as text styles. On iOS they are the system faces the canvas's Nunito, Inter and
 * Noto Sans TC stand in for: SF Pro Rounded, SF Pro and PingFang TC.
 */
export const font = {
  rounded: (weight: RoundedWeight) =>
    ({
      fontFamily: "ui-rounded",
      fontWeight: weight,
    }) satisfies TextStyle,
  text: (weight: TextWeight) => ({ fontWeight: weight }) satisfies TextStyle,
  hanzi: (weight: TextWeight) =>
    ({
      fontFamily: "PingFang TC",
      fontWeight: weight,
    }) satisfies TextStyle,
};

/** Whether jin's fonts can draw yet. iOS has them built in. */
export const useFontsReady = () => true;
