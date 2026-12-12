import { Pressable, StyleSheet, Text, View } from "react-native";

import { font } from "./foundations/font";
import { SymbolIcon } from "./foundations/symbol-icon";
import { color, fontSize } from "./foundations/tokens";

interface NavAction {
  label: string;
  handlePress: () => void;
}

export interface NavBarProps {
  title: string;
  /** Cancel, or the back chevron with the previous screen's name when `back` is set. */
  leading?: NavAction;
  /** The confirming action, in bold. */
  trailing?: NavAction;
  back?: boolean;
  /** The sheet grabber above the bar. */
  grabber?: boolean;
}

const Side = ({
  action,
  back,
  confirm,
}: {
  action?: NavAction;
  back?: boolean;
  confirm?: boolean;
}) => (
  <View style={[styles.side, confirm && styles.trailing]}>
    {action ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action.label}
        onPress={action.handlePress}
        hitSlop={8}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        {back ? (
          <View style={styles.chevron}>
            <SymbolIcon name="chevron.left" size={22} color={color.accent} />
          </View>
        ) : null}
        <Text style={[styles.label, confirm && styles.confirm]}>
          {action.label}
        </Text>
      </Pressable>
    ) : null}
  </View>
);

/** The inline bar of a pushed screen or a sheet: an action or back, a centred title, a confirming action. */
export const NavBar = ({
  title,
  leading,
  trailing,
  back = false,
  grabber = false,
}: NavBarProps) => (
  <View>
    {grabber ? <View style={styles.grabber} /> : null}
    <View style={styles.bar}>
      <Side action={leading} back={back} />
      <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <Side action={trailing} confirm />
    </View>
  </View>
);

const styles = StyleSheet.create({
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    marginTop: 6,
    borderRadius: 3,
    backgroundColor: color.hairline,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    paddingHorizontal: 16,
  },
  side: { flex: 1, flexDirection: "row" },
  trailing: { justifyContent: "flex-end" },
  action: { flexDirection: "row", alignItems: "center", gap: 2 },
  pressed: { opacity: 0.5 },
  chevron: { marginLeft: -8 },
  label: { ...font.text("400"), fontSize: fontSize.body, color: color.accent },
  confirm: font.text("600"),
  title: {
    ...font.text("600"),
    flexShrink: 1,
    fontSize: fontSize.body,
    color: color.ink,
  },
});
