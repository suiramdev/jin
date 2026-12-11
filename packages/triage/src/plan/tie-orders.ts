import {
  duplicateKey,
  GOOD_FIRST_ISSUE_CHOICE,
  NO_AREA,
  NO_DUPLICATE,
  NO_GOOD_FIRST_ISSUE,
} from "../questions/choices";
import { AREA_KEYS } from "../taxonomy/areas";
import type { AreaKey } from "../taxonomy/areas";
import { LEVELS } from "../taxonomy/levels";
import type { Level } from "../taxonomy/levels";
import type { TypeKey } from "../taxonomy/types";

export const TYPE_TIE_ORDER = [
  "bug",
  "documentation",
  "feature",
  "maintenance",
] as const satisfies readonly TypeKey[];

export const AREA_TIE_ORDER: readonly (AreaKey | typeof NO_AREA)[] = [
  NO_AREA,
  ...AREA_KEYS,
];

export const IMPACT_TIE_ORDER: readonly Level[] = LEVELS.toReversed();

export const GOOD_FIRST_ISSUE_TIE_ORDER = [
  NO_GOOD_FIRST_ISSUE,
  GOOD_FIRST_ISSUE_CHOICE,
] as const;

export const duplicateTieOrder = (candidates: readonly number[]) => [
  NO_DUPLICATE,
  ...candidates.toSorted((left, right) => left - right).map(duplicateKey),
];
