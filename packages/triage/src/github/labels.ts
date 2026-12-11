import { Effect, Schema } from "effect";

import { NOT_FOUND, repoPath, request } from "./client";
import type { GitHubClient } from "./client";
import { PAGE_SIZE } from "./paging";
import { LabelSchema } from "./schemas";

const RepositoryLabelSchema = Schema.Struct({
  color: Schema.String,
  description: Schema.optional(Schema.NullOr(Schema.String)),
  name: Schema.String,
});

export const addLabels = (
  client: GitHubClient,
  number: number,
  labels: readonly string[]
) =>
  request(
    client,
    "add labels",
    repoPath(client, `/issues/${number}/labels`),
    Schema.Array(LabelSchema),
    { body: { labels }, method: "POST" }
  );

export const removeLabel = (
  client: GitHubClient,
  number: number,
  labelName: string
) =>
  request(
    client,
    "remove label",
    repoPath(
      client,
      `/issues/${number}/labels/${encodeURIComponent(labelName)}`
    ),
    Schema.Array(LabelSchema),
    { method: "DELETE" }
  ).pipe(
    Effect.catchTag("GitHubRequestFailed", (failure) =>
      failure.reason.kind === "rejected" && failure.reason.status === NOT_FOUND
        ? Effect.logWarning(
            `label ${labelName} was already gone from #${number}`
          )
        : Effect.fail(failure)
    )
  );

const MAX_LABEL_PAGES = 10;

export const listRepositoryLabels = Effect.fnUntraced(
  function* listRepositoryLabels(client: GitHubClient) {
    const labels: (typeof RepositoryLabelSchema.Type)[] = [];

    for (let page = 1; page <= MAX_LABEL_PAGES; page += 1) {
      const batch = yield* request(
        client,
        "list labels",
        repoPath(client, `/labels?per_page=${PAGE_SIZE}&page=${page}`),
        Schema.Array(RepositoryLabelSchema),
        {}
      );

      labels.push(...batch);

      if (batch.length < PAGE_SIZE) {
        break;
      }
    }

    return labels;
  }
);

export const updateLabel = (
  client: GitHubClient,
  currentName: string,
  label: typeof RepositoryLabelSchema.Type
) =>
  request(
    client,
    "update label",
    repoPath(client, `/labels/${encodeURIComponent(currentName)}`),
    RepositoryLabelSchema,
    {
      body: {
        color: label.color,
        description: label.description,
        new_name: label.name,
      },
      method: "PATCH",
    }
  );

export const createLabel = (
  client: GitHubClient,
  label: typeof RepositoryLabelSchema.Type
) =>
  request(
    client,
    "create label",
    repoPath(client, "/labels"),
    RepositoryLabelSchema,
    { body: label, method: "POST" }
  );
