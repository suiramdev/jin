import type { Database, Transaction } from "@jin/db";
import { notes } from "@jin/db/schema/notes";
import { SCHEMA_VERSION } from "@jin/sync";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import type { UploadOp } from "./contract";

const MAX_NOTE_LENGTH = 10_000;

const notePut = z.object({
  body: z.string().max(MAX_NOTE_LENGTH),
  created_at: z.iso.datetime({ offset: true }),
});

const notePatch = notePut.partial();

export interface UploadResult {
  applied: number;
  rejected: { id: string; reason: string }[];
}

/** The server accepts writes from the current client schema and the one before (ADR 0003). */
export const isSupportedSchemaVersion = (version: number) =>
  version === SCHEMA_VERSION || version === SCHEMA_VERSION - 1;

/**
 * Deletes are soft and win over later edits: the row stays as a tombstone. A put never touches
 * another user's row or revives a deleted one.
 */
const applyNoteOp = async (tx: Transaction, userId: string, op: UploadOp) => {
  const owned = and(
    eq(notes.id, op.id),
    eq(notes.userId, userId),
    isNull(notes.deletedAt)
  );

  if (op.op === "DELETE") {
    await tx.update(notes).set({ deletedAt: new Date() }).where(owned);

    return;
  }

  if (op.op === "PATCH") {
    const data = notePatch.parse(op.data ?? {});
    const values: { body?: string; createdAt?: Date } = {};

    if (data.body !== undefined) {
      values.body = data.body;
    }

    if (data.created_at !== undefined) {
      values.createdAt = new Date(data.created_at);
    }

    if (Object.keys(values).length > 0) {
      await tx.update(notes).set(values).where(owned);
    }

    return;
  }

  const data = notePut.parse(op.data ?? {});
  await tx
    .insert(notes)
    .values({
      id: op.id,
      userId,
      body: data.body,
      createdAt: new Date(data.created_at),
    })
    .onConflictDoUpdate({
      target: notes.id,
      set: { body: data.body, createdAt: new Date(data.created_at) },
      setWhere: and(eq(notes.userId, userId), isNull(notes.deletedAt)),
    });
};

/**
 * Applies one batch from a client's upload queue in one transaction, holding a
 * per-user advisory lock so merges for one learner never race. Replaying a
 * batch is harmless: every op is idempotent.
 */
export const applyUpload = (
  db: Database,
  userId: string,
  ops: readonly UploadOp[]
) =>
  db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`
    );

    const result: UploadResult = { applied: 0, rejected: [] };

    for (const op of ops) {
      try {
        await applyNoteOp(tx, userId, op);
        result.applied += 1;
      } catch (error) {
        if (!(error instanceof z.ZodError)) {
          throw error;
        }

        result.rejected.push({ id: op.id, reason: z.prettifyError(error) });
      }
    }

    return result;
  });
