import { describe, expect, test } from "bun:test";

import { Temporal } from "temporal-polyfill";

import type { Rating, Review } from "./fsrs";
import { practiceOf, weakestItems } from "./practice";
import type { Skill } from "./skill";

const start = Temporal.Instant.from("2026-10-01T09:00:00Z");

const at = (days: number) => start.add({ minutes: Math.round(days * 24 * 60) });

let reviewCount = 0;

const answer = (
  wordId: string,
  skill: Skill,
  days: number,
  rating: Rating = "good"
) => {
  reviewCount += 1;

  return {
    id: `review-${String(reviewCount).padStart(4, "0")}`,
    wordId,
    skill,
    rating,
    reviewedAt: at(days),
  } satisfies Review;
};

const wellKnown = (wordId: string, skill: Skill) =>
  [0, 2, 7, 20, 50].map((days) => answer(wordId, skill, days));

const practice = (
  wordIds: readonly string[],
  reviews: readonly Review[],
  { now = at(60), timeZone = "UTC" } = {}
) => practiceOf({ wordIds, reviews, now, timeZone });

describe("word states", () => {
  const reviews = [
    ...wellKnown("known", "meaning"),
    ...wellKnown("known", "sound"),
    ...wellKnown("known", "writing"),
    ...wellKnown("strong-meaning", "meaning"),
    answer("strong-meaning", "sound", 58),
  ];

  const { words, counts, newWords } = practice(
    ["known", "strong-meaning", "fresh"],
    reviews
  );

  test("a word never practised is new, in every skill", () => {
    expect(words[2]?.state).toBe("new");

    expect(words[2]?.items.map((item) => item.state)).toEqual([
      "new",
      "new",
      "new",
    ]);

    expect(newWords).toEqual(["fresh"]);
  });

  test("a word is known when every skill is stable for 3 weeks or more", () => {
    expect(
      words[0]?.items.every((item) => (item.card?.stability ?? 0) >= 21)
    ).toBe(true);

    expect(words[0]?.state).toBe("known");
  });

  test("a word with one weak or unpractised skill is learning", () => {
    expect(words[1]?.items.map((item) => item.state)).toEqual([
      "known",
      "learning",
      "new",
    ]);

    expect(words[1]?.state).toBe("learning");
  });

  test("counts per state, for words and for each skill", () => {
    expect(counts).toEqual({
      words: { new: 1, learning: 1, known: 1 },
      meaning: { new: 1, learning: 0, known: 2 },
      sound: { new: 1, learning: 1, known: 1 },
      writing: { new: 2, learning: 0, known: 1 },
    });
  });
});

describe("due items", () => {
  test("most overdue first, and nothing that is not due yet", () => {
    const reviews = [
      answer("a", "meaning", 0, "again"),
      answer("b", "meaning", 40),
      answer("c", "meaning", 59.99),
      ...wellKnown("d", "meaning"),
    ];

    const { due, words } = practice(["a", "b", "c", "d"], reviews);

    const dueTimes = due.map((item) => item.due?.epochMilliseconds ?? 0);

    expect(dueTimes).toEqual(dueTimes.toSorted((x, y) => x - y));

    expect(
      due.flatMap((item) => (item.card ? [[item.wordId, item.skill]] : []))
    ).toEqual([
      ["a", "meaning"],
      ["b", "meaning"],
    ]);

    expect(words[3]?.items[0]?.due?.epochMilliseconds).toBeGreaterThan(
      at(60).epochMilliseconds
    );
  });

  test("a practised word's other skills are due from its first review", () => {
    const { due } = practice(["a"], [answer("a", "meaning", 10)]);

    expect(
      due.flatMap((item) => (item.card ? [] : [[item.skill, item.due]]))
    ).toEqual([
      ["sound", at(10)],
      ["writing", at(10)],
    ]);
  });

  test("a new word has nothing due", () => {
    expect(practice(["fresh"], []).due).toEqual([]);
  });

  test("ties follow the word order, then the skill order", () => {
    const { due } = practice(
      ["second", "first"],
      [answer("first", "meaning", 1), answer("second", "writing", 1)]
    );

    const unpractised = due.filter((item) => !item.card);

    expect(unpractised.map((item) => [item.wordId, item.skill])).toEqual([
      ["second", "meaning"],
      ["second", "sound"],
      ["first", "sound"],
      ["first", "writing"],
    ]);
  });
});

describe("rusty words", () => {
  test("the 3 due words with the lowest recall probability, lowest first", () => {
    const reviews = [
      answer("w1", "meaning", 30),
      answer("w2", "meaning", 10),
      answer("w3", "meaning", 40),
      answer("w4", "meaning", 20),
      answer("w5", "meaning", 59.99),
    ];

    const { rusty, words } = practice(["w1", "w2", "w3", "w4", "w5"], reviews);

    expect(rusty.map((word) => word.wordId)).toEqual(["w2", "w4", "w1"]);

    expect(rusty[0]?.retrievability).toBe(
      words[1]?.items[0]?.retrievability ?? 0
    );
  });

  test("skills never practised have no recall probability, so they make no word rusty", () => {
    const { due, rusty } = practice(
      ["fresh-skill"],
      [answer("fresh-skill", "meaning", 59.99)]
    );

    expect(due.length).toBe(2);
    expect(rusty).toEqual([]);
  });
});

describe("today", () => {
  test("counts answers and first practices on the learner's calendar day", () => {
    const now = Temporal.Instant.from("2026-12-12T03:00:00Z");

    const reviews = [
      {
        ...answer("old", "meaning", 0),
        reviewedAt: Temporal.Instant.from("2026-12-11T15:30:00Z"),
      },
      {
        ...answer("old", "sound", 0),
        reviewedAt: Temporal.Instant.from("2026-12-11T17:00:00Z"),
      },
      {
        ...answer("brand", "meaning", 0),
        reviewedAt: Temporal.Instant.from("2026-12-12T01:00:00Z"),
      },
      {
        ...answer("gone", "meaning", 0),
        reviewedAt: Temporal.Instant.from("2026-12-11T23:00:00Z"),
      },
    ];

    expect(practice(["old", "brand"], reviews, { now }).today).toEqual({
      answered: 1,
      newWords: 1,
      newWordsLeft: 4,
    });

    expect(
      practice(["old", "brand"], reviews, { now, timeZone: "Asia/Taipei" })
        .today
    ).toEqual({ answered: 3, newWords: 2, newWordsLeft: 3 });
  });

  test("at most 5 new words a day", () => {
    const reviews = ["a", "b", "c", "d", "e", "f"].map((wordId) =>
      answer(wordId, "meaning", 60)
    );

    expect(practice([], reviews).today).toEqual({
      answered: 6,
      newWords: 6,
      newWordsLeft: 0,
    });
  });
});

describe("weakest items", () => {
  test("the practised items of a skill, least recallable first", () => {
    const sound = practice(
      ["recent", "old", "unpractised"],
      [
        answer("recent", "sound", 55),
        answer("old", "sound", 30),
        answer("old", "meaning", 1),
      ]
    );

    expect(weakestItems(sound, "sound").map((item) => item.wordId)).toEqual([
      "old",
      "recent",
    ]);
  });
});
