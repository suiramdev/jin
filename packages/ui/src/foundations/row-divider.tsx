import { StyleSheet, View } from "react-native";

import { color } from "./tokens";

/** The hairline above a ListSection row, inset from the leading edge. */
export const RowDivider = ({ inset }: { inset: number }) => (
  <View style={[styles.divider, { left: inset }]} />
);

const styles = StyleSheet.create({
  divider: {
    position: "absolute",
    top: 0,
    right: 0,
    height: 1,
    backgroundColor: color.hairline,
  },
});
