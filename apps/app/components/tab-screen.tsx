import { LargeTitleHeader } from "@jin/ui/large-title-header";
import { color } from "@jin/ui/tokens";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

/**
 * A tab's root screen: the large title with its toolbar buttons, then the content. `grouped` puts
 * the content on the grey ground that ListSections sit on.
 */
export const TabScreen = ({
  title,
  trailing,
  grouped = false,
  children,
}: {
  title: string;
  trailing?: ReactNode;
  grouped?: boolean;
  children: ReactNode;
}) => (
  <View style={[styles.screen, grouped && styles.grouped]}>
    <LargeTitleHeader title={title} trailing={trailing} />
    {grouped ? (
      <ScrollView contentContainerStyle={styles.list}>{children}</ScrollView>
    ) : (
      children
    )}
  </View>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  grouped: { backgroundColor: color.grouped },
  list: { paddingTop: 22, paddingBottom: 32, gap: 22 },
});
