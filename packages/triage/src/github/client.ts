import { Data, Effect, Schema } from "effect";

const API_ROOT = "https://api.github.com";
export const WORKFLOW_ACTOR = "github-actions[bot]";
export const NOT_FOUND = 404;
const NO_CONTENT = 204;

type GitHubFailure =
  | { readonly kind: "unreachable"; readonly detail: string }
  | {
      readonly kind: "rejected";
      readonly status: number;
      readonly body: string;
    }
  | { readonly kind: "undecodable"; readonly detail: string };

export class GitHubRequestFailed extends Data.TaggedError(
  "GitHubRequestFailed"
)<{
  readonly operation: string;
  readonly reason: GitHubFailure;
}> {}

export interface GitHubClient {
  readonly repository: string;
  readonly token: string;
}

interface Call {
  readonly method?: string;
  readonly body?: unknown;
}

export const request = Effect.fnUntraced(function* request<
  S extends Schema.ConstraintDecoder<unknown>,
>(
  client: GitHubClient,
  operation: string,
  path: string,
  schema: S,
  call: Call
) {
  const response = yield* Effect.tryPromise({
    catch: (cause) =>
      new GitHubRequestFailed({
        operation,
        reason: { detail: String(cause), kind: "unreachable" },
      }),
    try: (signal) =>
      fetch(`${API_ROOT}${path}`, {
        body: call.body === undefined ? undefined : JSON.stringify(call.body),
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${client.token}`,
          "User-Agent": "jin-triage",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        method: call.method ?? "GET",
        signal,
      }),
  });

  if (!response.ok) {
    const body = yield* Effect.tryPromise({
      catch: (cause) =>
        new GitHubRequestFailed({
          operation,
          reason: { detail: String(cause), kind: "unreachable" },
        }),
      try: () => response.text(),
    });

    return yield* new GitHubRequestFailed({
      operation,
      reason: { body, kind: "rejected", status: response.status },
    });
  }

  if (response.status === NO_CONTENT) {
    return yield* Schema.decodeUnknownEffect(schema)(null).pipe(
      Effect.mapError(
        (cause: Schema.SchemaError) =>
          new GitHubRequestFailed({
            operation,
            reason: { detail: cause.message, kind: "undecodable" },
          })
      )
    );
  }

  const payload = yield* Effect.tryPromise({
    catch: (cause) =>
      new GitHubRequestFailed({
        operation,
        reason: { detail: String(cause), kind: "undecodable" },
      }),
    try: () => response.json(),
  });

  return yield* Schema.decodeUnknownEffect(schema)(payload).pipe(
    Effect.mapError(
      (cause: Schema.SchemaError) =>
        new GitHubRequestFailed({
          operation,
          reason: { detail: cause.message, kind: "undecodable" },
        })
    )
  );
});

export const repoPath = (client: GitHubClient, path: string) =>
  `/repos/${client.repository}${path}`;
