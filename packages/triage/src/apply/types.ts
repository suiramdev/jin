import { Effect } from "effect";

import { WORKFLOW_ACTOR } from "../github/client";
import type { GitHubClient } from "../github/client";
import { listIssueTypeEvents } from "../github/events";
import { setIssueType } from "../github/issues";
import type { Issue } from "../github/issues";
import { issueTypesRemovedByOthers } from "../history";
import type { SubjectKind } from "../questions/types";
import { DOCUMENTATION_LABEL } from "../taxonomy/labels";
import { ISSUE_TYPES, typeOfIssue, typesOfIssueType } from "../taxonomy/types";
import type { TypeKey } from "../taxonomy/types";

export const readTypes = Effect.fnUntraced(function* readTypes(
  client: GitHubClient,
  kind: SubjectKind,
  subject: Issue
) {
  const labels = subject.labels.map((label) => label.name);

  if (kind === "pull-request") {
    return { existingType: undefined, refusedTypes: [] };
  }

  const currentType = subject.type?.name;
  const events = yield* listIssueTypeEvents(client, subject.number);

  return {
    existingType: typeOfIssue(currentType, labels),
    refusedTypes: (events
      ? issueTypesRemovedByOthers(events, currentType, WORKFLOW_ACTOR)
      : []
    ).flatMap(typesOfIssueType),
  };
});

export const typeLabelsFor = (
  type: TypeKey | undefined,
  existingLabels: readonly string[],
  refusedLabels: readonly string[]
) =>
  type === "documentation" &&
  !existingLabels.includes(DOCUMENTATION_LABEL) &&
  !refusedLabels.includes(DOCUMENTATION_LABEL)
    ? [DOCUMENTATION_LABEL]
    : [];

export const applyType = Effect.fnUntraced(function* applyType(
  client: GitHubClient,
  kind: SubjectKind,
  number: number,
  type: TypeKey | undefined,
  dryRun: boolean
) {
  if (kind === "issue" && type !== undefined) {
    if (!dryRun) {
      yield* setIssueType(client, number, ISSUE_TYPES[type]);
    }

    return [`Issue type: ${ISSUE_TYPES[type]}`];
  }

  return [];
});
