import { Effect, Schema } from "effect";

import type { IssueFieldEvent } from "../history";
import { NOT_FOUND, repoPath, request } from "./client";
import type { GitHubClient } from "./client";
import { GraphQLErrorsSchema, graphql, ownerAndName } from "./graphql";
import { MAX_EVENT_PAGES } from "./paging";
import { IssueFieldValueSchema } from "./schemas";

const IssueFieldsQuery = `query ($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    issueFields(first: 100) {
      nodes { ... on IssueFieldCommon { fullDatabaseId name } }
    }
  }
}`;

const IssueFieldsSchema = Schema.Struct({
  data: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        repository: Schema.Struct({
          issueFields: Schema.Struct({
            nodes: Schema.Array(
              Schema.NullOr(
                Schema.Struct({
                  fullDatabaseId: Schema.optional(Schema.NullOr(Schema.String)),
                  name: Schema.optional(Schema.String),
                })
              )
            ),
          }),
        }),
      })
    )
  ),
  errors: GraphQLErrorsSchema,
});

interface IssueField {
  readonly id: number;
  readonly name: string;
}

export const listIssueFields = Effect.fnUntraced(function* listIssueFields(
  client: GitHubClient
) {
  const fields = yield* graphql(
    client,
    "list issue fields",
    IssueFieldsQuery,
    ownerAndName(client),
    IssueFieldsSchema
  );

  return fields.repository.issueFields.nodes.flatMap((node) =>
    node?.name && node.fullDatabaseId
      ? ([
          { id: Number(node.fullDatabaseId), name: node.name },
        ] satisfies IssueField[])
      : []
  );
});

const IssueFieldEventsQuery = `query ($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      timelineItems(
        first: 100
        after: $after
        itemTypes: [ISSUE_FIELD_ADDED_EVENT, ISSUE_FIELD_CHANGED_EVENT, ISSUE_FIELD_REMOVED_EVENT]
      ) {
        pageInfo { hasNextPage endCursor }
        nodes {
          __typename
          ... on IssueFieldAddedEvent {
            actor { __typename login }
            issueField { ... on IssueFieldCommon { name } }
            value
          }
          ... on IssueFieldChangedEvent {
            actor { __typename login }
            issueField { ... on IssueFieldCommon { name } }
            newValue
            previousValue
          }
          ... on IssueFieldRemovedEvent {
            actor { __typename login }
            issueField { ... on IssueFieldCommon { name } }
            options { name }
          }
        }
      }
    }
  }
}`;

const TimelineActorSchema = Schema.optional(
  Schema.NullOr(
    Schema.Struct({ __typename: Schema.String, login: Schema.String })
  )
);

const TimelineFieldSchema = Schema.optional(
  Schema.NullOr(Schema.Struct({ name: Schema.optional(Schema.String) }))
);

const OptionalText = Schema.optional(Schema.NullOr(Schema.String));

const FieldEventNodeSchema = Schema.Struct({
  __typename: Schema.String,
  actor: TimelineActorSchema,
  issueField: TimelineFieldSchema,
  newValue: OptionalText,
  options: Schema.optional(
    Schema.NullOr(Schema.Array(Schema.Struct({ name: Schema.String })))
  ),
  previousValue: OptionalText,
  value: OptionalText,
});

type FieldEventNode = typeof FieldEventNodeSchema.Type;

const IssueFieldEventsSchema = Schema.Struct({
  data: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        repository: Schema.Struct({
          issue: Schema.NullOr(
            Schema.Struct({
              timelineItems: Schema.Struct({
                nodes: Schema.Array(Schema.NullOr(FieldEventNodeSchema)),
                pageInfo: Schema.Struct({
                  endCursor: Schema.optional(Schema.NullOr(Schema.String)),
                  hasNextPage: Schema.Boolean,
                }),
              }),
            })
          ),
        }),
      })
    )
  ),
  errors: GraphQLErrorsSchema,
});

const restLogin = (actor: FieldEventNode["actor"]) => {
  if (!actor) {
    return;
  }

  return actor.__typename === "Bot" && !actor.login.endsWith("[bot]")
    ? `${actor.login}[bot]`
    : actor.login;
};

const FIELD_EVENT_KINDS: Readonly<Record<string, IssueFieldEvent["kind"]>> = {
  IssueFieldAddedEvent: "added",
  IssueFieldChangedEvent: "changed",
  IssueFieldRemovedEvent: "removed",
};

const toFieldEvent = (node: FieldEventNode) => {
  const kind = FIELD_EVENT_KINDS[node.__typename];

  if (kind === undefined) {
    return [];
  }

  const removed = kind === "removed";

  return [
    {
      actor: restLogin(node.actor),
      field: node.issueField?.name,
      kind,
      previous: removed
        ? node.options?.[0]?.name
        : (node.previousValue ?? undefined),
      value: removed ? undefined : (node.newValue ?? node.value ?? undefined),
    },
  ];
};

export const listIssueFieldEvents = Effect.fnUntraced(
  function* listIssueFieldEvents(client: GitHubClient, number: number) {
    const events: IssueFieldEvent[] = [];
    let after: string | null = null;

    for (let page = 1; page <= MAX_EVENT_PAGES; page += 1) {
      const history: (typeof IssueFieldEventsSchema.Type)["data"] & object =
        yield* graphql(
          client,
          "list issue field events",
          IssueFieldEventsQuery,
          { ...ownerAndName(client), after, number },
          IssueFieldEventsSchema
        );

      const timeline = history.repository.issue?.timelineItems;

      if (!timeline) {
        return events;
      }

      events.push(
        ...timeline.nodes.flatMap((node) => (node ? toFieldEvent(node) : []))
      );

      if (!timeline.pageInfo.hasNextPage || !timeline.pageInfo.endCursor) {
        return events;
      }

      after = timeline.pageInfo.endCursor;
    }

    return events;
  }
);

export const setIssueFieldValues = (
  client: GitHubClient,
  number: number,
  values: readonly { readonly field_id: number; readonly value: string }[]
) =>
  request(
    client,
    "set issue field values",
    repoPath(client, `/issues/${number}/issue-field-values`),
    Schema.Array(IssueFieldValueSchema),
    { body: { issue_field_values: values }, method: "POST" }
  );

export const clearIssueFieldValue = (
  client: GitHubClient,
  number: number,
  fieldId: number
) =>
  request(
    client,
    "clear issue field value",
    repoPath(client, `/issues/${number}/issue-field-values/${fieldId}`),
    Schema.Null,
    { method: "DELETE" }
  ).pipe(
    Effect.catchTag("GitHubRequestFailed", (failure) =>
      failure.reason.kind === "rejected" && failure.reason.status === NOT_FOUND
        ? Effect.logWarning(`field ${fieldId} was already empty on #${number}`)
        : Effect.fail(failure)
    )
  );
