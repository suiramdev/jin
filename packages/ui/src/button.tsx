import { Button as UniversalButton, Host } from "@expo/ui";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "filled" | "outlined" | "text";
}

/** App code imports jin's components, never @expo/ui, so an SDK break is fixed here (ADR 0005). */
export const Button = ({ label, onPress, variant = "filled" }: ButtonProps) => (
  <Host matchContents>
    <UniversalButton label={label} onPress={onPress} variant={variant} />
  </Host>
);
