import { RATINGS } from "@jin/core/fsrs";
import { IMPORT_KINDS } from "@jin/core/imports";
import {
  DAILY_GOAL_RANGE,
  LANGUAGES,
  ROMANIZATIONS,
  SCRIPTS,
} from "@jin/core/settings";
import { EXERCISES, SKILLS, SKILL_OF_EXERCISE } from "@jin/core/skill";
import { WORD_ORIGINS } from "@jin/core/word";
import type { Database } from "@jin/db";
import { SCHEMA_VERSION } from "@jin/sync";
import type { WritableTableName, clientWritable } from "@jin/sync";
import { wallOf } from "@jin/sync/hlc";
import { isAppendOnly } from "@jin/sync/merge";
import type { Fields } from "@jin/sync/types";
import { Temporal } from "temporal-polyfill";
import { z } from "zod";

import { applyWrite } from "./apply";
import type { Rows, Write } from "./apply";
import type { UploadOp } from "./contract";
import { postgresRows } from "./rows";

const MAX_NOTE_LENGTH = 10_000;
const MAX_CHARACTERS_LENGTH = 64;
const MAX_READING_LENGTH = 256;
const MAX_MEANING_LENGTH = 2000;
const MAX_TIME_ZONE_LENGTH = 64;
const TRANSACTION_TIMEOUT_MS = 30_000;
const MAX_CLOCK_DRIFT_MS = 5 * 60 * 1000;

const timestamp = z.iso.datetime({ offset: true });

const isTimeZone = (zone: string) => {
  try {
    Temporal.Now.zonedDateTimeISO(zone);

    return true;
  } catch {
    return false;
  }
};

const fieldsFor = {
  notes: {
    body: z.string().max(MAX_NOTE_LENGTH),
    created_at: timestamp,
  },
  words: {
    characters: z.string().min(1).max(MAX_CHARACTERS_LENGTH),
    reading: z.string().min(1).max(MAX_READING_LENGTH),
    meaning: z.string().max(MAX_MEANING_LENGTH),
    origin: z.enum(WORD_ORIGINS),
    import_id: z.uuid().nullish(),
    created_at: timestamp,
    updated_at: timestamp,
  },
  imports: {
    kind: z.enum(IMPORT_KINDS),
    created_at: timestamp,
  },
  settings: {
    script: z.enum(SCRIPTS).nullish(),
    romanization: z.enum(ROMANIZATIONS).nullish(),
    app_language: z.enum(LANGUAGES).nullish(),
    meaning_language: z.enum(LANGUAGES).nullish(),
    daily_goal: z
      .number()
      .int()
      .min(DAILY_GOAL_RANGE.min)
      .max(DAILY_GOAL_RANGE.max)
      .nullish(),
    reminder_time: z
      .string()
      .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u)
      .nullish(),
    time_zone: z
      .string()
      .max(MAX_TIME_ZONE_LENGTH)
      .refine(isTimeZone, "Unknown time zone")
      .nullish(),
  },
  reviews: {
    word_id: z.uuid(),
    skill: z.enum(SKILLS),
    rating: z.enum(RATINGS),
    exercise: z.enum(EXERCISES),
    reviewed_at: timestamp,
  },
} satisfies {
  [Table in WritableTableName]: Record<
    (typeof clientWritable)[Table][number],
    z.ZodType
  >;
};

const isWritable = (table: string): table is WritableTableName =>
  Object.hasOwn(fieldsFor, table);

const putSchemas = {
  notes: z.object(fieldsFor.notes),
  words: z.object(fieldsFor.words),
  imports: z.object(fieldsFor.imports),
  settings: z.object(fieldsFor.settings),
  reviews: z
    .object(fieldsFor.reviews)
    .refine(
      (review) => SKILL_OF_EXERCISE[review.exercise] === review.skill,
      "The skill is not the one the exercise trains"
    ),
};

const patchSchemas = {
  notes: putSchemas.notes.partial(),
  words: putSchemas.words.partial(),
  imports: putSchemas.imports.partial(),
  settings: putSchemas.settings.partial(),
  reviews: z.object(fieldsFor.reviews).partial(),
};

interface Rejection {
  id: string;
  reason: string;
}

/** The server accepts writes from the current client schema and the one before (ADR 0003). */
export const isSupportedSchemaVersion = (version: number) =>
  version === SCHEMA_VERSION || version === SCHEMA_VERSION - 1;

/**
 * Validates one op against its table's client-writable fields; other fields are dropped. An op that
 * fails validation, targets a table clients cannot write, or patches or deletes an append-only row,
 * is rejected. A patch with no client-writable field is skipped: it writes nothing.
 */
export const planOp = (op: UploadOp) => {
  const { table } = op;

  if (!isWritable(table)) {
    return {
      outcome: "reject",
      reason: `${table} is written by the server only`,
    } as const;
  }

  if (op.op !== "PUT" && isAppendOnly(table)) {
    return {
      outcome: "reject",
      reason: `${table} rows are only ever inserted`,
    } as const;
  }

  if (op.op === "DELETE") {
    return { outcome: "apply", table, write: { write: "delete" } } as const;
  }

  const parsed = (
    op.op === "PUT" ? putSchemas[table] : patchSchemas[table]
  ).safeParse(op.data ?? {});

  if (!parsed.success) {
    return {
      outcome: "reject",
      reason: z.prettifyError(parsed.error),
    } as const;
  }

  if (op.op === "PATCH" && Object.keys(parsed.data).length === 0) {
    return { outcome: "skip" } as const;
  }

  const fields: Fields = parsed.data;

  const write = {
    write: op.op === "PUT" ? "put" : "patch",
    fields,
  } satisfies Write;

  return { outcome: "apply", table, write } as const;
};

interface Outcome {
  applied: number;
  rejected: Rejection[];
}

const trustedHlc = (hlc: string | undefined, now: number) =>
  hlc !== undefined && wallOf(hlc) <= now + MAX_CLOCK_DRIFT_MS
    ? hlc
    : undefined;

const notAhead = (write: Write, now: number) => {
  const reviewedAt = z
    .object({ reviewed_at: timestamp })
    .safeParse(write.write === "delete" ? {} : write.fields);

  if (
    write.write === "delete" ||
    !reviewedAt.success ||
    Temporal.Instant.from(reviewedAt.data.reviewed_at).epochMilliseconds <=
      now + MAX_CLOCK_DRIFT_MS
  ) {
    return write;
  }

  return {
    ...write,
    fields: {
      ...write.fields,
      reviewed_at: Temporal.Instant.fromEpochMilliseconds(now).toString(),
    },
  };
};

/**
 * Applies the ops in order and counts those that changed a row. An op with no HLC, or one too far
 * ahead of the server's clock, is stamped by the server instead (`applyWrite`), so one device with
 * a wrong clock cannot win every later edit. For the same reason, a review timed too far ahead of
 * the server's clock is logged at the server's time: the review log is append-only, so a review
 * dated years ahead could never be corrected.
 */
export const applyOps = async (
  rows: Rows,
  userId: string,
  ops: readonly UploadOp[]
) => {
  const applyFrom = async (index: number, outcome: Outcome) => {
    const op = ops[index];

    if (!op) {
      return outcome;
    }

    const plan = planOp(op);

    if (plan.outcome === "reject") {
      return applyFrom(index + 1, {
        ...outcome,
        rejected: [...outcome.rejected, { id: op.id, reason: plan.reason }],
      });
    }

    if (plan.outcome === "skip") {
      return applyFrom(index + 1, outcome);
    }

    const now = Temporal.Now.instant().epochMilliseconds;

    const changed = await applyWrite(rows, {
      userId,
      table: plan.table,
      id: op.id.toLowerCase(),
      hlc: trustedHlc(op.hlc, now),
      now,
      write: notAhead(plan.write, now),
    });

    return applyFrom(index + 1, {
      ...outcome,
      applied: outcome.applied + (changed ? 1 : 0),
    });
  };

  const { applied, rejected } = await applyFrom(0, {
    applied: 0,
    rejected: [],
  });

  return { applied, rejected };
};

/**
 * Applies one batch from a client's upload queue in one transaction, holding a per-user advisory
 * lock so merges for one learner never race. Invalid ops are rejected and left out; the rest run in
 * order under the merge rules (`applyWrite`). Replaying a batch is harmless: every op is
 * idempotent. `applied` counts the ops that changed a row; an op that matched nothing, such as a
 * put on another learner's id, is neither applied nor rejected.
 */
export const applyUpload = (
  db: Database,
  userId: string,
  ops: readonly UploadOp[]
) =>
  db.$transaction(
    async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;

      return applyOps(postgresRows(tx), userId, ops);
    },
    { timeout: TRANSACTION_TIMEOUT_MS }
  );
