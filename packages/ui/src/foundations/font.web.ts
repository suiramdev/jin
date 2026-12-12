import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { Nunito_700Bold } from "@expo-google-fonts/nunito/700Bold";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito/800ExtraBold";
import { Nunito_900Black } from "@expo-google-fonts/nunito/900Black";
import { useFonts } from "expo-font";
import type { TextStyle } from "react-native";

import { fontFamily } from "./tokens";

const FACES = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
};

const ROUNDED = {
  "700": "Nunito_700Bold",
  "800": "Nunito_800ExtraBold",
  "900": "Nunito_900Black",
} as const satisfies Record<string, keyof typeof FACES>;

const TEXT = {
  "400": "Inter_400Regular",
  "500": "Inter_500Medium",
  "600": "Inter_600SemiBold",
  "700": "Inter_700Bold",
} as const satisfies Record<string, keyof typeof FACES>;

/**
 * jin's three faces as text styles. The web bundles Nunito and Inter, one family per weight, in front
 * of the canvas's stacks. Chinese uses the system's font (PingFang TC, Microsoft JhengHei): Noto Sans
 * TC is about 7 MB a weight, too much for the offline cache.
 */
export const font = {
  rounded: (weight: keyof typeof ROUNDED) =>
    ({
      fontFamily: `${ROUNDED[weight]}, ${fontFamily.rounded}`,
      fontWeight: weight,
    }) satisfies TextStyle,
  text: (weight: keyof typeof TEXT) =>
    ({
      fontFamily: `${TEXT[weight]}, ${fontFamily.text}`,
      fontWeight: weight,
    }) satisfies TextStyle,
  hanzi: (weight: keyof typeof TEXT) =>
    ({
      fontFamily: `"PingFang TC", "Microsoft JhengHei", ${fontFamily.hanzi}`,
      fontWeight: weight,
    }) satisfies TextStyle,
};

/** Whether jin's fonts can draw yet: true once they load, or fail and fall back. */
export const useFontsReady = () => {
  const [loaded, error] = useFonts(FACES);

  return loaded || error !== null;
};
