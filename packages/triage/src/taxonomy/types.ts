import { DOCUMENTATION_LABEL } from "./labels";

const TYPE_KEYS = ["bug", "documentation", "feature", "maintenance"] as const;

export type TypeKey = (typeof TYPE_KEYS)[number];

export const ISSUE_TYPES = {
  bug: "Bug",
  documentation: "Task",
  feature: "Feature",
  maintenance: "Task",
} as const satisfies Record<TypeKey, string>;

export const typesOfIssueType = (name: string) =>
  TYPE_KEYS.filter((key) => ISSUE_TYPES[key] === name);

export const typeOfIssue = (
  issueType: string | undefined,
  labels: readonly string[]
) => {
  const keys = issueType === undefined ? [] : typesOfIssueType(issueType);

  if (keys.length > 1) {
    return labels.includes(DOCUMENTATION_LABEL)
      ? "documentation"
      : "maintenance";
  }

  return keys[0];
};
