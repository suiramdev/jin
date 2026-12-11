import { Effect } from "effect";

import { WORKFLOW_ACTOR } from "../github/client";
import type { GitHubClient } from "../github/client";
import {
  clearIssueFieldValue,
  listIssueFieldEvents,
  listIssueFields,
  setIssueFieldValues,
} from "../github/fields";
import { fieldEntriesOf } from "../github/issues";
import type { Issue } from "../github/issues";
import { fieldValuesRemovedByOthers, lastFieldActor } from "../history";
import type { Plan } from "../plan/input";
import type { SubjectKind } from "../questions/types";
import { FIELD_KEYS, fieldValuesOf, ISSUE_FIELDS } from "../taxonomy/fields";
import type { FieldKey, FieldValues } from "../taxonomy/fields";
import { isLevel } from "../taxonomy/levels";
import type { Level } from "../taxonomy/levels";

interface FieldState {
  readonly existingFields: FieldValues;
  readonly refusedFields: Partial<Record<FieldKey, Level[]>>;
  readonly workflowPriority: boolean;
}

const NO_FIELDS: FieldState = {
  existingFields: {},
  refusedFields: {},
  workflowPriority: false,
};

export const readFields = Effect.fnUntraced(function* readFields(
  client: GitHubClient,
  kind: SubjectKind,
  subject: Issue
) {
  if (kind === "pull-request") {
    return NO_FIELDS;
  }

  const existingFields = fieldValuesOf(fieldEntriesOf(subject));
  const events = yield* listIssueFieldEvents(client, subject.number);

  const refusedFields: Partial<Record<FieldKey, Level[]>> = {};

  for (const key of FIELD_KEYS) {
    refusedFields[key] = fieldValuesRemovedByOthers(
      events,
      ISSUE_FIELDS[key],
      existingFields[key],
      WORKFLOW_ACTOR
    ).filter(isLevel);
  }

  const state: FieldState = {
    existingFields,
    refusedFields,
    workflowPriority:
      existingFields.priority !== undefined &&
      lastFieldActor(events, ISSUE_FIELDS.priority) === WORKFLOW_ACTOR,
  };

  return state;
});

export const applyFields = Effect.fnUntraced(function* applyFields(
  client: GitHubClient,
  number: number,
  plan: Plan,
  dryRun: boolean
) {
  const keys = FIELD_KEYS.filter(
    (key) => plan.fields[key] !== undefined || plan.cleared.includes(key)
  );

  if (keys.length === 0) {
    return [];
  }

  const defined = yield* listIssueFields(client);

  const idOf = (key: FieldKey) =>
    defined.find((field) => field.name === ISSUE_FIELDS[key])?.id;

  const missing = keys.filter((key) => idOf(key) === undefined);

  for (const key of missing) {
    yield* Effect.sync(() =>
      console.log(
        `::warning::The repository owner has no ${ISSUE_FIELDS[key]} issue field, so triage left it unset.`
      )
    );
  }

  const values = FIELD_KEYS.flatMap((key) => {
    const id = idOf(key);
    const value = plan.fields[key];

    return id !== undefined && value !== undefined
      ? [{ field_id: id, value }]
      : [];
  });

  if (values.length > 0 && !dryRun) {
    yield* setIssueFieldValues(client, number, values);
  }

  for (const key of plan.cleared) {
    const id = idOf(key);

    if (id !== undefined && !dryRun) {
      yield* clearIssueFieldValue(client, number, id);
    }
  }

  return [
    ...FIELD_KEYS.flatMap((key) => {
      const value = plan.fields[key];

      return value !== undefined && idOf(key) !== undefined
        ? [`${ISSUE_FIELDS[key]}: ${value}`]
        : [];
    }),
    ...plan.cleared.flatMap((key) =>
      idOf(key) === undefined ? [] : [`${ISSUE_FIELDS[key]}: cleared`]
    ),
    ...missing.map((key) => `${ISSUE_FIELDS[key]}: no such issue field`),
  ];
});
