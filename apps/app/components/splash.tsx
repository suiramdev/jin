import { LogoWrite } from "@jin/ui/logo-write";
import { color } from "@jin/ui/tokens";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const HOLD_MS = 300;
const DISSOLVE_MS = 350;

/**
 * The launch screen over the app: the logo writes itself in white on vermilion once, holds, then
 * dissolves into whatever the app shows by then. The native splash is the same vermilion, so the
 * hand-over does not flash. With Reduce Motion the logo is static for as long as writing takes, then
 * the splash dissolves: a fade, not motion. It takes touches and screen-reader focus until it dissolves.
 */
export const Splash = ({ onDone }: { onDone: () => void }) => {
  const opacity = useSharedValue(1);
  const [dissolving, setDissolving] = useState(false);

  const dissolve = useCallback(() => {
    setDissolving(true);

    opacity.set(
      withDelay(
        HOLD_MS,
        withTiming(
          0,
          { duration: DISSOLVE_MS, reduceMotion: ReduceMotion.Never },
          (finished) => {
            if (finished) {
              scheduleOnRN(onDone);
            }
          }
        ),
        ReduceMotion.Never
      )
    );
  }, [onDone, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      style={[styles.splash, style]}
      pointerEvents={dissolving ? "none" : "auto"}
      accessible={!dissolving}
      accessibilityLabel="jin"
      accessibilityViewIsModal={!dissolving}
    >
      <View style={styles.logo}>
        <LogoWrite tone="white" size={148} mode="once" onFinish={dissolve} />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  splash: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.accent,
  },
  logo: { marginBottom: 24 },
});
