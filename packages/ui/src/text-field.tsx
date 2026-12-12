import { Host, TextInput } from "@expo/ui";

import { color, radius, space } from "./foundations/tokens";

export interface TextFieldProps {
  label: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  secure?: boolean;
  /** Changing the key clears the field. */
  resetKey?: string | number;
}

export const TextField = ({
  label,
  placeholder,
  onChangeText,
  secure,
  resetKey,
}: TextFieldProps) => (
  <Host matchContents={{ vertical: true }} style={{ alignSelf: "stretch" }}>
    <TextInput
      key={resetKey}
      accessibilityLabel={label}
      placeholder={placeholder ?? label}
      onChangeText={onChangeText}
      secureTextEntry={secure}
      autoCapitalize="none"
      style={{
        padding: space[3],
        borderRadius: radius.field,
        backgroundColor: color.grouped,
      }}
    />
  </Host>
);
