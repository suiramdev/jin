/** jin's one token module (ADR 0005). Each target reads it its own way. */
export const color = {
  accent: "#D9480F",
  text: "#1C1917",
  textMuted: "#78716C",
  surface: "#FFFFFF",
  surfaceMuted: "#F5F5F4",
  border: "#E7E5E4",
  danger: "#B91C1C",
  success: "#15803D",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 16 } as const;

export const type = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  body: { fontSize: 17, lineHeight: 22, fontWeight: "400" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
} as const;

export const motion = {
  fast: 150,
  base: 250,
  spring: { damping: 18, stiffness: 220, mass: 1 },
} as const;
