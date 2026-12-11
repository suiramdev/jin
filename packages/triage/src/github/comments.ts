import { Effect, Schema } from "effect";

import { repoPath, request } from "./client";
import type { GitHubClient } from "./client";
import { PAGE_SIZE } from "./paging";
import { UserSchema } from "./schemas";

const MAX_COMMENT_PAGES = 10;

const CommentSchema = Schema.Struct({
  body: Schema.optional(Schema.NullOr(Schema.String)),
  id: Schema.Number,
  user: Schema.optional(Schema.NullOr(UserSchema)),
});

export type Comment = typeof CommentSchema.Type;

export const listComments = Effect.fnUntraced(function* listComments(
  client: GitHubClient,
  number: number
) {
  const comments: Comment[] = [];

  for (let page = 1; page <= MAX_COMMENT_PAGES; page += 1) {
    const batch = yield* request(
      client,
      "list comments",
      repoPath(
        client,
        `/issues/${number}/comments?per_page=${PAGE_SIZE}&page=${page}`
      ),
      Schema.Array(CommentSchema),
      {}
    );

    comments.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
  }

  return comments;
});

export const createComment = (
  client: GitHubClient,
  number: number,
  body: string
) =>
  request(
    client,
    "create comment",
    repoPath(client, `/issues/${number}/comments`),
    CommentSchema,
    { body: { body }, method: "POST" }
  );

export const updateComment = (
  client: GitHubClient,
  commentId: number,
  body: string
) =>
  request(
    client,
    "update comment",
    repoPath(client, `/issues/comments/${commentId}`),
    CommentSchema,
    { body: { body }, method: "PATCH" }
  );

export const deleteComment = (client: GitHubClient, commentId: number) =>
  request(
    client,
    "delete comment",
    repoPath(client, `/issues/comments/${commentId}`),
    Schema.Null,
    { method: "DELETE" }
  );
