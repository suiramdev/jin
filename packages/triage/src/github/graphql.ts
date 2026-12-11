import { Effect, Schema } from "effect";

import { GitHubRequestFailed, request } from "./client";
import type { GitHubClient } from "./client";

export const GraphQLErrorsSchema = Schema.optional(
  Schema.Array(Schema.Struct({ message: Schema.String }))
);

interface GraphQLEnvelope<Data> {
  readonly data?: Data | null | undefined;
  readonly errors?: readonly { readonly message: string }[] | undefined;
}

type GraphQLVariables = Readonly<
  Record<
    string,
    string | number | null | Readonly<Record<string, string | number>>
  >
>;

export const graphql = Effect.fnUntraced(function* graphql<Data>(
  client: GitHubClient,
  operation: string,
  query: string,
  variables: GraphQLVariables,
  schema: Schema.ConstraintDecoder<GraphQLEnvelope<Data>>
) {
  const response: GraphQLEnvelope<Data> = yield* request(
    client,
    operation,
    "/graphql",
    schema,
    { body: { query, variables }, method: "POST" }
  );

  if (response.errors && response.errors.length > 0) {
    return yield* new GitHubRequestFailed({
      operation,
      reason: {
        body: response.errors.map((error) => error.message).join("; "),
        kind: "rejected",
        status: 200,
      },
    });
  }

  if (response.data === undefined || response.data === null) {
    return yield* new GitHubRequestFailed({
      operation,
      reason: { detail: "no data in the response", kind: "undecodable" },
    });
  }

  return response.data;
});

export const ownerAndName = (client: GitHubClient) => {
  const [owner = "", name = ""] = client.repository.split("/");

  return { name, owner };
};
