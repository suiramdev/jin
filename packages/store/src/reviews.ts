import { RATINGS } from "@jin/core/fsrs";
import type { Rating } from "@jin/core/fsrs";
import { practiceOf } from "@jin/core/practice";
import { SKILLS, SKILL_OF_EXERCISE } from "@jin/core/skill";
import type { Exercise } from "@jin/core/skill";
import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { Temporal } from "temporal-polyfill";
import { uuidv7 } from "uuidv7";
import { z } from "zod";

import { insertRow, isoOf } from "./write";

/**
 * The review log. Each review names its word by the id that survived a merge, resolved through
 * `aliases`, so reviews logged on two devices for a word added on both count for the one word.
 */
export const REVIEWS_QUERY =
  "SELECT reviews.id, COALESCE(aliases.survivor_id, reviews.word_id) AS word_id, reviews.skill, reviews.rating, reviews.reviewed_at FROM reviews LEFT JOIN aliases ON aliases.id = reviews.word_id";

/** The live words, oldest first: the order new words come in. */
export const PRACTICE_WORDS_QUERY =
  "SELECT id FROM words ORDER BY created_at, id";

const instant = z.string().transform((text, context) => {
  try {
    return Temporal.Instant.from(text);
  } catch {
    context.addIssue({ code: "custom", message: "Expected an instant" });

    return z.NEVER;
  }
});

const reviewRow = z
  .object({
    id: z.string(),
    word_id: z.string(),
    skill: z.enum(SKILLS),
    rating: z.enum(RATINGS),
    reviewed_at: instant,
  })
  .transform((row) => ({
    id: row.id,
    wordId: row.word_id,
    skill: row.skill,
    rating: row.rating,
    reviewedAt: row.reviewed_at,
  }));

/**
 * Logs one answer to the review log: the word, the exercise and how it went. The skill is the one
 * the exercise trains. Like every write, it queues for upload while offline.
 */
export const logReview = async (
  db: AbstractPowerSyncDatabase,
  userId: string,
  {
    wordId,
    exercise,
    rating,
    reviewedAt = Temporal.Now.instant(),
  }: {
    wordId: string;
    exercise: Exercise;
    rating: Rating;
    reviewedAt?: Temporal.Instant;
  }
) => {
  const id = uuidv7();

  await insertRow(db, "reviews", id, {
    user_id: userId,
    word_id: wordId,
    skill: SKILL_OF_EXERCISE[exercise],
    rating,
    exercise,
    reviewed_at: isoOf(reviewedAt),
  });

  return id;
};

const zoneOr = (timeZone: string | null | undefined) => {
  try {
    return Temporal.Now.zonedDateTimeISO(timeZone ?? undefined).timeZoneId;
  } catch {
    return Temporal.Now.timeZoneId();
  }
};

/**
 * Reads the words and the review log in one read transaction, and derives practice and progress at
 * `now` (`practiceOf` in @jin/core/practice): word states and their counts, due items, new words,
 * rusty words, each skill's recall probability, and today's totals in `timeZone`, the learner's
 * setting; without a valid one, the device's. A review this app version cannot read, such as a
 * skill added by a newer one, is left out.
 */
export const readPractice = async (
  db: AbstractPowerSyncDatabase,
  {
    now,
    timeZone,
  }: { now: Temporal.Instant; timeZone?: string | null | undefined }
) => {
  const [words, rows] = await db.readTransaction((tx) =>
    Promise.all([
      tx.getAll<{ id: string }>(PRACTICE_WORDS_QUERY),
      tx.getAll<unknown>(REVIEWS_QUERY),
    ])
  );

  return practiceOf({
    wordIds: words.map((word) => word.id),
    reviews: rows.flatMap((row) => {
      const review = reviewRow.safeParse(row);

      return review.success ? [review.data] : [];
    }),
    now,
    timeZone: zoneOr(timeZone),
  });
};
