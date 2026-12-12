import { SymbolView } from "expo-symbols";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";

const MATERIAL = {
  plus: "add",
  bell: "notifications",
  "bolt.fill": "bolt",
  "book.fill": "menu_book",
  "chart.bar.fill": "bar_chart",
  "person.crop.circle.fill": "account_circle",
  "person.fill": "person",
  "exclamationmark.circle.fill": "error",
  "exclamationmark.triangle.fill": "warning",
  "info.circle.fill": "info",
  "checkmark.circle.fill": "check_circle",
  "chevron.right": "chevron_right",
  "chevron.left": "chevron_left",
  "arrow.triangle.2.circlepath": "sync",
  "character.book.closed.fill": "translate",
  "wifi.slash": "wifi_off",
  xmark: "close",
} as const satisfies Partial<Record<SFSymbol, AndroidSymbol>>;

/** An SF Symbol jin draws. Each one names its Material Symbol, which the web and Android show. */
export type SymbolName = keyof typeof MATERIAL;

/** A symbol as the `sf` and `md` names a native tab icon takes. */
export const tabIcon = (name: SymbolName) => ({ sf: name, md: MATERIAL[name] });

/** One SF Symbol on iOS, its Material Symbol elsewhere. Decorative: label the control around it. */
export const SymbolIcon = ({
  name,
  size,
  color,
}: {
  name: SymbolName;
  size: number;
  color: string;
}) => (
  <SymbolView
    name={{ ios: name, android: MATERIAL[name], web: MATERIAL[name] }}
    size={size}
    tintColor={color}
    accessible={false}
  />
);
