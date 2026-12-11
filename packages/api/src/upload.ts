import type { Database } from "@jin/db";
import { SCHEMA_VERSION } from "@jin/sync";
import { Temporal } from "temporal-polyfill";
import { z } from "zod";

import type { UploadOp } from "./contract";

const MAX_NOTE_LENGTH = 10_000;

const notePut = z.object({
  body: z.string().max(MAX_NOTE_LENGTH),
  created_at: z.iso.datetime({ offset: true }),
});

const notePatch = notePut.partial();

interface Rejection {
  id: string;
  reason: string;
}

/** The server accepts writes from the current client schema and the one before (ADR 0003). */
export const isSupportedSchemaVersion = (version: number) =>
  version === SCHEMA_VERSION || version === SCHEMA_VERSION - 1;

const noteQueries = (db: Database, userId: string, op: UploadOp) => {
  const owned = { id: op.id, userId, deletedAt: null };

  if (op.op === "DELETE") {
    const deletedAt = Temporal.Now.instant().toString();

    return {
      queries: [db.note.updateMany({ where: owned, data: { deletedAt } })],
    };
  }

  if (op.op === "PATCH") {
    const patch = notePatch.safeParse(op.data ?? {});

    if (!patch.success) {
      return { error: patch.error };
    }

    const { body, created_at: createdAt } = patch.data;

    return {
      queries: [
        db.note.updateMany({ where: owned, data: { body, createdAt } }),
      ],
    };
  }

  const put = notePut.safeParse(op.data ?? {});

  if (!put.success) {
    return { error: put.error };
  }

  const note = { body: put.data.body, createdAt: put.data.created_at };

  return {
    queries: [
      db.note.createMany({
        data: [{ id: op.id, userId, ...note }],
        skipDuplicates: true,
      }),
      db.note.updateMany({ where: owned, data: note }),
    ],
  };
};

/**
 * Applies one batch from a client's upload queue in one transaction, holding a per-user advisory
 * lock so merges for one learner never race. Invalid ops are rejected and left out; the rest run in
 * order. Replaying a batch is harmless: every op is idempotent.
 *
 * Deletes are soft and win over later edits: the row stays as a tombstone. A put never touches
 * another user's row or revives a deleted one: it inserts when the id is new, then updates only a
 * row this user owns and has not deleted. `applied` counts the ops that changed a row; an op that
 * matched nothing, such as a put on another learner's id, is neither applied nor rejected.
 */
export const applyUpload = async (
  db: Database,
  userId: string,
  ops: readonly UploadOp[]
) => {
  const planned = ops.map((op) => ({ op, plan: noteQueries(db, userId, op) }));

  const rejected = planned.flatMap(({ op, plan }) =>
    plan.error ? [{ id: op.id, reason: z.prettifyError(plan.error) }] : []
  ) satisfies Rejection[];

  const writes = planned.flatMap(({ plan }, index) =>
    (plan.queries ?? []).map((query) => ({ index, query }))
  );

  const [, ...counts] = await db.$transaction([
    db.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
    ...writes.map((write) => write.query),
  ]);

  const changed = new Set(
    writes.flatMap((write, position) =>
      (counts[position]?.count ?? 0) > 0 ? [write.index] : []
    )
  );

  return { applied: changed.size, rejected };
};
