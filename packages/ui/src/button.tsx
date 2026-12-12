import { Pressable, StyleSheet, Text, View } from "react-native";

import { font } from "./foundations/font";
import { color, fontSize, hue, radius } from "./foundations/tokens";
import { Spinner } from "./spinner";

export interface ButtonProps {
  /** Sentence case: the style sets it in capitals. */
  label: string;
  /** Leave it out while the action is not built yet, with `state="disabled"`. */
  onPress?: () => void;
  /** prominent is the main action, bordered the second choice, plain a quiet text button. */
  variant?: "prominent" | "bordered" | "plain";
  tone?: "accent" | "blue" | "gold" | "jade" | "neutral";
  /** large fills the width, small hugs its label. */
  size?: "large" | "small";
  state?: "default" | "disabled" | "loading";
}

const colorsOf = (tone: NonNullable<ButtonProps["tone"]>) =>
  tone === "neutral"
    ? { solid: color.inkSecondary, edge: color.separator }
    : hue[tone];

/**
 * jin's button. prominent and bordered faces sit on a darker edge and drop onto it when pressed;
 * plain dims. Loading swaps the label for a Spinner. App code imports it, never `@expo/ui`.
 */
export const Button = ({
  label,
  onPress,
  variant = "prominent",
  tone = "accent",
  size = "large",
  state = "default",
}: ButtonProps) => {
  const { solid, edge } = colorsOf(tone);
  const disabled = state === "disabled";
  const raised = variant !== "plain";
  const depth = { large: 4, small: 3 }[size] * Number(raised);
  const roomy = size === "large" && raised;
  const corner = size === "large" ? radius.button : radius.field;

  const face = {
    prominent: solid,
    bordered: color.ground,
    plain: "transparent",
  }[variant];

  const edgeColor = variant === "bordered" ? color.separator : edge;

  const labelColor = disabled
    ? color.inkTertiary
    : { prominent: color.ground, bordered: solid, plain: solid }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: state === "loading" }}
      disabled={state !== "default"}
      onPress={onPress}
      style={size === "large" ? styles.large : styles.small}
    >
      {({ pressed }) => (
        <View
          style={{
            borderRadius: corner,
            backgroundColor: disabled || !raised ? "transparent" : edgeColor,
            paddingBottom: pressed ? 0 : depth,
            marginTop: pressed ? depth : 0,
          }}
        >
          <View
            style={[
              styles.face,
              roomy ? styles.faceLarge : styles.faceSmall,
              { borderRadius: corner },
              {
                backgroundColor: disabled && raised ? color.separator : face,
              },
              variant === "bordered" && !disabled && styles.bordered,
              !raised && pressed && styles.dimmed,
            ]}
          >
            {state === "loading" ? (
              <Spinner
                size="sm"
                tone={variant === "prominent" ? "white" : "neutral"}
              />
            ) : (
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  roomy ? styles.labelLarge : styles.labelSmall,
                  { color: labelColor },
                ]}
              >
                {label}
              </Text>
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  large: { alignSelf: "stretch" },
  small: { alignSelf: "flex-start" },
  face: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  faceLarge: { height: 52, paddingHorizontal: 20 },
  faceSmall: { height: 40, paddingHorizontal: 16 },
  bordered: { borderWidth: 2, borderColor: color.separator },
  dimmed: { opacity: 0.55 },
  label: { ...font.rounded("800"), textTransform: "uppercase" },
  labelLarge: { fontSize: fontSize.body },
  labelSmall: { fontSize: fontSize.subheadline },
});
