export const LEVELS = ["Low", "Medium", "High"] as const;

export type Level = (typeof LEVELS)[number];

export const isLevel = (value: string | undefined): value is Level =>
  LEVELS.some((level) => level === value);
