import { font } from "@jin/ui/font";
import { LogoWrite } from "@jin/ui/logo-write";
import { color, fontSize } from "@jin/ui/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

const SHOW_TEXT_AFTER_MS = 1000;

/**
 * The wait while this device's words open: the logo writes itself on a loop, and the words appear
 * only if the wait passes a second, so a quick open is just the logo.
 */
export const Loading = () => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SHOW_TEXT_AFTER_MS);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View
      style={styles.screen}
      accessible
      accessibilityLabel="Opening your words"
      accessibilityRole="progressbar"
    >
      <View style={styles.content}>
        <LogoWrite tone="accent" size={112} mode="loop" />
        <View style={[styles.text, !slow && styles.hidden]}>
          <Text style={styles.title}>Opening your words</Text>
          <Text style={styles.detail}>This only takes a moment.</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.ground,
  },
  content: { alignItems: "center", gap: 28, marginBottom: 40 },
  text: { alignItems: "center", gap: 4 },
  hidden: { opacity: 0 },
  title: { ...font.rounded("800"), fontSize: fontSize.body, color: color.ink },
  detail: {
    ...font.text("400"),
    fontSize: fontSize.footnote,
    color: color.inkSecondary,
  },
});
