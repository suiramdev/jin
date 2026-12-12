import { Temporal } from "temporal-polyfill";
import {
  Rating as Grade,
  defaultLearningSteps,
  defaultRelearningSteps,
  defineChrono,
  defineScheduler,
  schedulerDesiredRetentionMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerStatsMiddleware,
} from "ts-fsrs";
import { FSRS7Model, FSRS7_DEFAULT_WEIGHTS } from "ts-fsrs/models/fsrs-7";
import { z } from "zod";

import type { Skill } from "./skill";
import { sorted } from "./sorted";

/** How an answer went, as FSRS grades it. */
export const RATINGS = ["again", "hard", "good", "easy"] as const;

export type Rating = (typeof RATINGS)[number];

const gradeOf = {
  again: Grade.Again,
  hard: Grade.Hard,
  good: Grade.Good,
  easy: Grade.Easy,
} as const satisfies Record<Rating, Grade>;

const MS_PER_DAY = 86_400_000;

const epochMs = z.number().finite();

const timesOf = z.object({
  dueAt: epochMs,
  lastReviewAt: epochMs.nullish().transform((time) => time ?? null),
});

const revlogTimesOf = timesOf.extend({ reviewTime: epochMs });

const epochMsChrono = defineChrono({
  schema: {
    time: epochMs,
    card: timesOf,
    revlog: revlogTimesOf,
  },
  normalize: z
    .union([
      z.object({ card: timesOf, time: epochMs }).transform(({ card }) => card),
      z.object({ revlog: revlogTimesOf }).transform(({ revlog }) => revlog),
    ])
    .transform(({ dueAt, lastReviewAt }) => ({
      previous: lastReviewAt,
      current: dueAt,
    })),
  defaultValue: {
    card: ({ previous, time }: { previous?: number | null; time: number }) => ({
      dueAt: time,
      lastReviewAt: previous ?? null,
    }),
    revlog: ({
      previous,
      time,
    }: {
      previous?: { previous: number | null; current: number } | null;
      time: number;
    }) => ({
      dueAt: time,
      lastReviewAt: previous?.previous ?? null,
      reviewTime: previous?.current ?? time,
    }),
  },
  create: () => ({
    now: () => Temporal.Now.instant().epochMilliseconds,
    compare: (left: number, right: number) => Math.sign(left - right),
    difference: (from: number, to: number) => (to - from) / MS_PER_DAY,
    add: (from: number, days: number) => from + Math.round(days * MS_PER_DAY),
  }),
});

const scheduler = defineScheduler({ model: FSRS7Model, chrono: epochMsChrono })
  .use(
    schedulerDesiredRetentionMiddleware,
    schedulerStatsMiddleware,
    schedulerScheduledDaysMiddleware,
    schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware,
    schedulerMonotonicIntervalMiddleware
  )
  .create({
    config: {
      fractionalDays: true,
      weights: FSRS7_DEFAULT_WEIGHTS,
      enableShortTerm: true,
      desiredRetention: 0.9,
      learningSteps: [...defaultLearningSteps],
      relearningSteps: [...defaultRelearningSteps],
      allowModelOverride: true,
      maximumInterval: 36_500,
    },
  });

/** One answer, from the review log: a (word, skill) item, how it went, and when. */
export interface Review {
  id: string;
  wordId: string;
  skill: Skill;
  rating: Rating;
  reviewedAt: Temporal.Instant;
}

const toInstant = (epochMilliseconds: number) =>
  Temporal.Instant.fromEpochMilliseconds(epochMilliseconds);

const byTime = (a: Review, b: Review) => {
  const order = Temporal.Instant.compare(a.reviewedAt, b.reviewedAt);

  if (order !== 0) {
    return order;
  }

  return a.id < b.id ? -1 : Number(a.id > b.id);
};

/**
 * Replays one (word, skill) item's reviews into its FSRS card, or undefined when it has none. The
 * reviews are taken in time order, ties broken by id, so devices holding the same log in any order
 * derive the same card. An early review is scheduled like any other.
 */
export const replay = (reviews: readonly Review[]) => {
  const ordered = sorted(reviews, byTime);
  const [first] = ordered;

  if (!first) {
    return;
  }

  let card = scheduler.newCard({ now: first.reviewedAt.epochMilliseconds });

  for (const review of ordered) {
    ({ card } = scheduler.review({
      card,
      grade: gradeOf[review.rating],
      now: review.reviewedAt.epochMilliseconds,
    }));
  }

  return {
    due: toInstant(card.dueAt),
    lastReviewedAt: toInstant(card.lastReviewAt ?? card.dueAt),
    stability: card.stability,
    stabilityFast: card.stabilityFast,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
  };
};

export type Card = NonNullable<ReturnType<typeof replay>>;

/** The probability, from 0 to 1, that the learner recalls the item at `now`. */
export const retrievabilityOf = (card: Card, now: Temporal.Instant) =>
  scheduler.model.forgettingCurve(
    card,
    Math.max(
      0,
      scheduler.chrono.difference(
        card.lastReviewedAt.epochMilliseconds,
        now.epochMilliseconds
      )
    )
  );
