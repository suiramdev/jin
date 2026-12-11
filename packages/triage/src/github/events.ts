import { Effect, Schema } from "effect";

import { repoPath, request } from "./client";
import type { GitHubClient } from "./client";
import { MAX_EVENT_PAGES, PAGE_SIZE } from "./paging";
import { IssueTypeSchema, UserSchema } from "./schemas";

const LabelEventSchema = Schema.Struct({
  actor: Schema.optional(Schema.NullOr(UserSchema)),
  event: Schema.String,
  label: Schema.optional(Schema.Struct({ name: Schema.String })),
});

export const listLabelEvents = Effect.fnUntraced(function* listLabelEvents(
  client: GitHubClient,
  number: number
) {
  const events: (typeof LabelEventSchema.Type)[] = [];

  for (let page = 1; page <= MAX_EVENT_PAGES; page += 1) {
    const batch = yield* request(
      client,
      "list issue events",
      repoPath(
        client,
        `/issues/${number}/events?per_page=${PAGE_SIZE}&page=${page}`
      ),
      Schema.Array(LabelEventSchema),
      {}
    );

    events.push(...batch);

    if (batch.length < PAGE_SIZE) {
      return events;
    }
  }
});

const IssueTypeEventSchema = Schema.Struct({
  actor: Schema.optional(Schema.NullOr(UserSchema)),
  event: Schema.optional(Schema.String),
  issue_type: Schema.optional(Schema.NullOr(IssueTypeSchema)),
  prev_issue_type: Schema.optional(Schema.NullOr(IssueTypeSchema)),
});

export const listIssueTypeEvents = Effect.fnUntraced(
  function* listIssueTypeEvents(client: GitHubClient, number: number) {
    const events: (typeof IssueTypeEventSchema.Type)[] = [];

    for (let page = 1; page <= MAX_EVENT_PAGES; page += 1) {
      const batch = yield* request(
        client,
        "list issue timeline",
        repoPath(
          client,
          `/issues/${number}/timeline?per_page=${PAGE_SIZE}&page=${page}`
        ),
        Schema.Array(IssueTypeEventSchema),
        {}
      );

      events.push(...batch);

      if (batch.length < PAGE_SIZE) {
        return events;
      }
    }
  }
);
