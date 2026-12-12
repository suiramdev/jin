import type { WordOrigin } from "@jin/core/word";
import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { Temporal } from "temporal-polyfill";
import { uuidv7 } from "uuidv7";

import { insertRow, updateRow } from "./write";

/** The vocabulary bank, newest first. Timestamps have a fixed width, so text order is time order. */
export const WORDS_QUERY = "SELECT * FROM words ORDER BY created_at DESC";

/** What the learner gives for a new word. */
export interface NewWord {
  characters: string;
  reading: string;
  meaning: string;
  origin: WordOrigin;
  importId?: string | null;
}

const timestamp = () =>
  Temporal.Now.instant().toString({ fractionalSecondDigits: 3 });

/** Adds a word to the bank. Writes go through PowerSync, so they queue for upload while offline. */
export const addWord = async (
  db: AbstractPowerSyncDatabase,
  userId: string,
  word: NewWord
) => {
  const id = uuidv7();
  const createdAt = timestamp();

  await insertRow(db, "words", id, {
    user_id: userId,
    characters: word.characters,
    reading: word.reading,
    meaning: word.meaning,
    origin: word.origin,
    import_id: word.importId ?? null,
    created_at: createdAt,
    updated_at: createdAt,
  });

  return id;
};

/** Edits a word's characters, reading or meaning. Returns false when the word is not here. */
export const editWord = (
  db: AbstractPowerSyncDatabase,
  id: string,
  changes: Partial<Pick<NewWord, "characters" | "reading" | "meaning">>
) => updateRow(db, "words", id, { ...changes, updated_at: timestamp() });

/** Deletes a word. The server keeps a tombstone, so a late edit from another device cannot revive it. */
export const deleteWord = async (db: AbstractPowerSyncDatabase, id: string) => {
  await db.execute("DELETE FROM words WHERE id = ?", [id]);
};
