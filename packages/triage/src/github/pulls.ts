import { Effect, Schema } from "effect";

import { repoPath, request } from "./client";
import type { GitHubClient } from "./client";
import { PAGE_SIZE } from "./paging";

const MAX_FILE_PAGES = 30;

const PullRequestSchema = Schema.Struct({
  draft: Schema.optional(Schema.Boolean),
});

const PullRequestFileSchema = Schema.Struct({ filename: Schema.String });

export const getPullRequest = (client: GitHubClient, number: number) =>
  request(
    client,
    "get pull request",
    repoPath(client, `/pulls/${number}`),
    PullRequestSchema,
    {}
  );

const listFilesPage = (client: GitHubClient, number: number, page: number) =>
  request(
    client,
    "list pull request files",
    repoPath(
      client,
      `/pulls/${number}/files?per_page=${PAGE_SIZE}&page=${page}`
    ),
    Schema.Array(PullRequestFileSchema),
    {}
  );

export const listPullRequestFiles = Effect.fnUntraced(
  function* listPullRequestFiles(client: GitHubClient, number: number) {
    const files: string[] = [];

    for (let page = 1; page <= MAX_FILE_PAGES; page += 1) {
      const batch = yield* listFilesPage(client, number, page);

      files.push(...batch.map((file) => file.filename));

      if (batch.length < PAGE_SIZE) {
        break;
      }
    }

    return files;
  }
);
