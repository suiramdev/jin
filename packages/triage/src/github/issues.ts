import { Schema } from "effect";

import { repoPath, request } from "./client";
import type { GitHubClient } from "./client";
import { PAGE_SIZE } from "./paging";
import {
  IssueFieldValueSchema,
  IssueTypeSchema,
  LabelSchema,
  UserSchema,
} from "./schemas";

const IssueSchema = Schema.Struct({
  body: Schema.optional(Schema.NullOr(Schema.String)),
  issue_field_values: Schema.optional(
    Schema.NullOr(Schema.Array(IssueFieldValueSchema))
  ),
  labels: Schema.Array(LabelSchema),
  milestone: Schema.optional(
    Schema.NullOr(Schema.Struct({ title: Schema.String }))
  ),
  number: Schema.Number,
  pull_request: Schema.optional(Schema.Unknown),
  state: Schema.optional(Schema.String),
  title: Schema.String,
  type: Schema.optional(Schema.NullOr(IssueTypeSchema)),
  user: Schema.optional(Schema.NullOr(UserSchema)),
});

export type Issue = typeof IssueSchema.Type;

export const fieldEntriesOf = (issue: Issue) =>
  (issue.issue_field_values ?? []).map((entry) => ({
    name: entry.issue_field_name ?? undefined,
    value: entry.single_select_option?.name,
  }));

export const getIssue = (client: GitHubClient, number: number) =>
  request(
    client,
    "get issue",
    repoPath(client, `/issues/${number}`),
    IssueSchema,
    {}
  );

export const listOpenIssues = (client: GitHubClient) =>
  request(
    client,
    "list open issues",
    repoPath(
      client,
      `/issues?state=open&sort=created&direction=desc&per_page=${PAGE_SIZE}`
    ),
    Schema.Array(IssueSchema),
    {}
  );

export const setIssueType = (
  client: GitHubClient,
  number: number,
  issueType: string
) =>
  request(
    client,
    "set issue type",
    repoPath(client, `/issues/${number}`),
    IssueSchema,
    { body: { type: issueType }, method: "PATCH" }
  );
