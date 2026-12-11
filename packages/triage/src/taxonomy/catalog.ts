import { AREAS, AREA_KEYS } from "./areas";
import {
  DOCUMENTATION_LABEL,
  GOOD_FIRST_ISSUE_LABEL,
  HELP_WANTED_LABEL,
} from "./labels";
import type { LabelDefinition } from "./labels";

export const LABELS: readonly LabelDefinition[] = [
  {
    color: "0075ca",
    description: "A Task issue about the README, product doc, ADRs or guides",
    name: DOCUMENTATION_LABEL,
  },
  {
    color: "7057ff",
    description: "Fully specified, small and well scoped, good for newcomers",
    name: GOOD_FIRST_ISSUE_LABEL,
  },
  {
    color: "008672",
    description: "Fully specified and open to outside contributors",
    name: HELP_WANTED_LABEL,
  },
  ...AREA_KEYS.map((key) => {
    const { color, description, name } = AREAS[key];

    return { color, description, name };
  }),
];
