import type { Database } from "@jin/db";
import { SCHEMA_VERSION } from "@jin/sync";
import type { clientWritable } from "@jin/sync";
import { Temporal } from "temporal-polyfill";
import { z } from "zod";

import type { UploadOp } from "./contract";

const MAX_NOTE_LENGTH = 10_000;

const noteFields = {
  body: z.string().max(MAX_NOTE_LENGTH),
  created_at: z.iso.datetime({ offset: true }),
} satisfies Record<(typeof clientWritable.notes)[number], z.ZodType>;

const notePut = z.object(noteFields);

const notePatch = notePut.partial();

type NotePatch = z.infer<typeof notePatch>;

const noteColumns: <Fields extends NotePatch>(
  fields: Fields
) => { body: Fields["body"]; createdAt: Fields["created_at"] } = (fields) => ({
  body: fields.body,
  createdAt: fields.created_at,
});

interface Rejection {
  id: string;
  reason: string;
}

/** The server accepts writes from the current client schema and the one before (ADR 0003). */
export const isSupportedSchemaVersion = (version: number) =>
  version === SCHEMA_VERSION || version === SCHEMA_VERSION - 1;

/**
 * What one op writes to `notes`, with the client's fields mapped to Prisma's columns. A patch with
 * no client-writable field plans no write; an op that fails validation plans an error.
 */
export const planNoteOp = (op: UploadOp) => {
  if (op.op === "DELETE") {
    return { write: "delete" } as const;
  }

  if (op.op === "PATCH") {
    const patch = notePatch.safeParse(op.data ?? {});

    if (!patch.success) {
      return { error: patch.error };
    }

    const columns = noteColumns(patch.data);
    const changes = Object.values(columns).some((value) => value !== undefined);

    return changes ? ({ write: "update", columns } as const) : {};
  }

  const put = notePut.safeParse(op.data ?? {});

  if (!put.success) {
    return { error: put.error };
  }

  return { write: "upsert", columns: noteColumns(put.data) } as const;
};

const noteQueries = (
  db: Database,
  userId: string,
  op: UploadOp,
  plan: ReturnType<typeof planNoteOp>
) => {
  const owned = { id: op.id, userId, deletedAt: null };

  if (plan.write === "delete") {
    const deletedAt = Temporal.Now.instant().toString();

    return [db.note.updateMany({ where: owned, data: { deletedAt } })];
  }

  if (plan.write === "update") {
    return [db.note.updateMany({ where: owned, data: plan.columns })];
  }

  if (plan.write === "upsert") {
    return [
      db.note.createMany({
        data: [{ id: op.id, userId, ...plan.columns }],
        skipDuplicates: true,
      }),
      db.note.updateMany({ where: owned, data: plan.columns }),
    ];
  }

  return [];
};

/**
 * Applies one batch from a client's upload queue in one transaction, holding a per-user advisory
 * lock so merges for one learner never race. Invalid ops are rejected and left out; the rest run in
 * order. Replaying a batch is harmless: every op is idempotent.
 *
 * Deletes are soft and win over later edits: the row stays as a tombstone. A put never touches
 * another user's row or revives a deleted one: it inserts when the id is new, then updates only a
 * row this user owns and has not deleted. `applied` counts the ops that changed a row; an op that
 * matched nothing, such as a put on another learner's id, is neither applied nor rejected. So is a
 * patch with no client-writable field (`clientWritable` in `@jin/sync`): it writes nothing.
 */
export const applyUpload = async (
  db: Database,
  userId: string,
  ops: readonly UploadOp[]
) => {
  const planned = ops.map((op) => ({ op, plan: planNoteOp(op) }));

  const rejected = planned.flatMap(({ op, plan }) =>
    plan.error ? [{ id: op.id, reason: z.prettifyError(plan.error) }] : []
  ) satisfies Rejection[];

  const writes = planned.flatMap(({ op, plan }, index) =>
    noteQueries(db, userId, op, plan).map((query) => ({ index, query }))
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
