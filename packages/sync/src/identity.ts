import { wordKey } from "@jin/core/word";

import type { WritableTableName } from ".";
import type { Fields } from "./types";

/**
 * What makes two rows of a table one record, as the columns to match on. Two words are one when
 * their characters and reading normalise alike (`wordKey`), stored as `natural_key`; a learner has
 * one settings row, so any two match. Tables not listed never merge. The client and the server
 * both write these columns from it, so they cannot derive different keys.
 */
export const identityOf: Partial<
  Record<WritableTableName, (fields: Fields) => Record<string, string>>
> = {
  words: (fields) => ({
    natural_key: wordKey({
      characters: String(fields.characters ?? ""),
      reading: String(fields.reading ?? ""),
    }),
  }),
  settings: () => ({}),
};
