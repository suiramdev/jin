import { Temporal } from "temporal-polyfill";

import { replay, retrievabilityOf } from "./fsrs";
import type { Card, Review } from "./fsrs";
import { SKILLS } from "./skill";
import type { Skill } from "./skill";
import { sorted } from "./sorted";

const KNOWN_STABILITY_DAYS = 21;
const NEW_WORDS_PER_DAY = 5;
const RUSTY_WORDS = 3;

/**
 * Where a learner stands with a word, or with one of its skills: new when never practised, known
 * when stable for 3 weeks or more (FSRS stability of 21 days; for a word, every skill), learning
 * otherwise.
 */
export type State = "new" | "learning" | "known";

/** One (word, skill) item, at a given time. */
export interface Item {
  wordId: string;
  skill: Skill;
  state: State;
  /** Undefined until the skill is practised. */
  card: Card | undefined;
  /**
   * When the item is due: its card's due time, or, for a skill not practised yet, the word's first
   * review. Undefined while the word itself is new.
   */
  due: Temporal.Instant | undefined;
  /** The probability, from 0 to 1, of recalling it now; undefined until the skill is practised. */
  retrievability: number | undefined;
}

const stateOf = (card: Card | undefined) => {
  if (!card) {
    return "new" as const;
  }

  return card.stability >= KNOWN_STABILITY_DAYS
    ? ("known" as const)
    : ("learning" as const);
};

const wordStateOf = (items: readonly Item[]) => {
  if (items.every((item) => item.state === "new")) {
    return "new" as const;
  }

  return items.every((item) => item.state === "known")
    ? ("known" as const)
    : ("learning" as const);
};

const groupBy = <Value>(
  values: readonly Value[],
  keyOf: (value: Value) => string
) => {
  const groups = new Map<string, Value[]>();

  for (const value of values) {
    const key = keyOf(value);
    const group = groups.get(key);

    if (group) {
      group.push(value);
    } else {
      groups.set(key, [value]);
    }
  }

  return groups;
};

const earliest = (reviews: readonly Review[]) => {
  let first: Temporal.Instant | undefined;

  for (const { reviewedAt } of reviews) {
    if (!first || Temporal.Instant.compare(reviewedAt, first) < 0) {
      first = reviewedAt;
    }
  }

  return first;
};

const countStates = (states: readonly State[]) => ({
  new: states.filter((state) => state === "new").length,
  learning: states.filter((state) => state === "learning").length,
  known: states.filter((state) => state === "known").length,
});

const isDue = (
  item: Item,
  now: Temporal.Instant
): item is Item & { due: Temporal.Instant } =>
  item.due !== undefined && Temporal.Instant.compare(item.due, now) <= 0;

/**
 * Everything practice and progress need, derived from the live words and the review log at `now`.
 * Reviews must name words by their surviving id (aliases resolved); reviews of words not in
 * `wordIds` count only towards today's totals. "Today" is the calendar day of `now` in `timeZone`,
 * the learner's time zone setting.
 *
 * - `words`: each word's state, and its three skill items, in `wordIds` order.
 * - `counts`: how many words are new, learning or known, overall and per skill.
 * - `due`: the due (word, skill) items, most overdue first; ties follow `wordIds`, then skill.
 * - `newWords`: the ids of words never practised, in `wordIds` order.
 * - `rusty`: the 3 due words with the lowest recall probability, lowest first. A word's recall
 *   probability is that of its least recallable due skill; skills never practised have none.
 * - `today`: the answers given today, the new words first practised today, and how many more new
 *   words today allows (5 a day).
 */
export const practiceOf = ({
  wordIds,
  reviews,
  now,
  timeZone,
}: {
  wordIds: readonly string[];
  reviews: readonly Review[];
  now: Temporal.Instant;
  timeZone: string;
}) => {
  const byWord = groupBy(reviews, (review) => review.wordId);

  const introducedAt = new Map(
    [...byWord].map(([wordId, ofWord]) => [wordId, earliest(ofWord)] as const)
  );

  const words = wordIds.map((wordId) => {
    const bySkill = groupBy(byWord.get(wordId) ?? [], (review) => review.skill);

    const items = SKILLS.map((skill) => {
      const card = replay(bySkill.get(skill) ?? []);

      return {
        wordId,
        skill,
        state: stateOf(card),
        card,
        due: card?.due ?? introducedAt.get(wordId),
        retrievability: card && retrievabilityOf(card, now),
      } satisfies Item;
    });

    return { wordId, state: wordStateOf(items), items };
  });

  const items = words.flatMap((word) => word.items);

  const due = sorted(
    items.filter((item) => isDue(item, now)),
    (a, b) => Temporal.Instant.compare(a.due, b.due)
  );

  const rusty = sorted(
    words.flatMap(({ wordId, items: ofWord }) => {
      const recall = ofWord.flatMap((item) =>
        isDue(item, now) && item.retrievability !== undefined
          ? [item.retrievability]
          : []
      );

      return recall.length > 0
        ? [{ wordId, retrievability: Math.min(...recall) }]
        : [];
    }),
    (a, b) => a.retrievability - b.retrievability
  ).slice(0, RUSTY_WORDS);

  const statesOf = (skill: Skill) =>
    items.flatMap((item) => (item.skill === skill ? [item.state] : []));

  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();

  const isToday = (instant: Temporal.Instant | undefined) =>
    instant?.toZonedDateTimeISO(timeZone).toPlainDate().equals(today) ?? false;

  const newToday = [...introducedAt.values()].filter(isToday).length;

  return {
    words,
    counts: {
      words: countStates(words.map((word) => word.state)),
      meaning: countStates(statesOf("meaning")),
      sound: countStates(statesOf("sound")),
      writing: countStates(statesOf("writing")),
    },
    due,
    newWords: words.flatMap((word) =>
      word.state === "new" ? [word.wordId] : []
    ),
    rusty,
    today: {
      answered: reviews.filter((review) => isToday(review.reviewedAt)).length,
      newWords: newToday,
      newWordsLeft: Math.max(0, NEW_WORDS_PER_DAY - newToday),
    },
  };
};

export type Practice = ReturnType<typeof practiceOf>;

/**
 * The practised items of one skill, least recallable first: the weakest words for an exercise
 * that trains it.
 */
export const weakestItems = (practice: Practice, skill: Skill) =>
  sorted(
    practice.words
      .flatMap((word) => word.items)
      .filter(
        (item) => item.skill === skill && item.retrievability !== undefined
      ),
    (a, b) => (a.retrievability ?? 0) - (b.retrievability ?? 0)
  );
