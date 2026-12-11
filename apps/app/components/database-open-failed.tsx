import { Button } from "@jin/ui/button";
import { color, space, type } from "@jin/ui/tokens";
import { StyleSheet, Text, View } from "react-native";

/** Shown when this device's database will not open, so the learner can retry or sign out. */
export const DatabaseOpenFailed = ({ onRetry }: { onRetry: () => void }) => (
  <View style={styles.box}>
    <Text style={styles.title}>Your notes could not open on this device</Text>
    <Text style={styles.detail}>
      Private browsing or a full disk can block the storage jin keeps them in.
      Try again, or sign out.
    </Text>
    <Button label="Try again" onPress={onRetry} />
  </View>
);

const styles = StyleSheet.create({
  box: { gap: space.sm, alignItems: "flex-start" },
  title: { ...type.body, fontWeight: "600", color: color.text },
  detail: { ...type.caption, color: color.textMuted },
});
