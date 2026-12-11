import { isLevel } from "./levels";
import type { Level } from "./levels";

export const ISSUE_FIELDS = {
  impact: "Impact",
  priority: "Priority",
} as const;

export type FieldKey = keyof typeof ISSUE_FIELDS;

export const FIELD_KEYS: readonly FieldKey[] = ["impact", "priority"];

export type FieldValues = Partial<Record<FieldKey, Level>>;

export const fieldValuesOf = (
  values: readonly {
    readonly name: string | undefined;
    readonly value: string | undefined;
  }[]
) => {
  const levels: FieldValues = {};

  for (const key of FIELD_KEYS) {
    const value = values.find(
      (entry) => entry.name === ISSUE_FIELDS[key]
    )?.value;

    if (isLevel(value)) {
      levels[key] = value;
    }
  }

  return levels;
};
