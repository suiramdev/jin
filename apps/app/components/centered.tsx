import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** Centres a message a little above the middle of the space it has, as the Doop frames place it. */
export const Centered = ({ children }: { children: ReactNode }) => (
  <View style={styles.centered}>{children}</View>
);

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", paddingBottom: 64 },
});
