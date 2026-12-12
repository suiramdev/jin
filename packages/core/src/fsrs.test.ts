import { describe, expect, test } from "bun:test";

import { Temporal } from "temporal-polyfill";

import { replay, retrievabilityOf } from "./fsrs";
import type { Rating, Review } from "./fsrs";

const start = Temporal.Instant.from("2026-12-01T09:00:00Z");

const at = (days: number) => start.add({ hours: days * 24 });

const review = (id: string, days: number, rating: Rating = "good") =>
  ({
    id,
    wordId: "word",
    skill: "meaning",
    rating,
    reviewedAt: at(days),
  }) satisfies Review;

describe("replay", () => {
  test("an item with no reviews has no card", () => {
    expect(replay([])).toBeUndefined();
  });

  test("the same reviews in any order give the same card", () => {
    const first = review("a", 0);
    const second = review("b", 2, "hard");
    const third = review("c", 6, "again");
    const fourth = review("d", 7);
    const fifth = review("e", 15, "easy");
    const inOrder = replay([first, second, third, fourth, fifth]);

    expect(replay([fifth, fourth, third, second, first])).toEqual(inOrder);

    expect(replay([third, first, fifth, second, fourth])).toEqual(inOrder);
  });

  test("reviews at the same time are taken in id order", () => {
    const tied = [review("b", 1, "again"), review("a", 1, "easy")];

    expect(replay([review("0", 0), ...tied])).toEqual(
      replay([review("0", 0), review("a", 1, "easy"), review("b", 1, "again")])
    );

    expect(replay([review("0", 0), ...tied])).not.toEqual(
      replay([review("0", 0), review("a", 1, "again"), review("b", 1, "easy")])
    );
  });

  test("good answers spread the reviews out, a lapse brings the item back", () => {
    const good = replay([review("a", 0), review("b", 4), review("c", 16)]);

    const lapsed = replay([
      review("a", 0),
      review("b", 4),
      review("c", 16, "again"),
    ]);

    expect(good?.stability).toBeGreaterThan(lapsed?.stability ?? Infinity);
    expect(good?.lapses).toBe(0);
    expect(lapsed?.lapses).toBe(1);

    expect(
      Temporal.Instant.compare(good?.due ?? start, lapsed?.due ?? start)
    ).toBe(1);
  });

  test("an early review, before the item is due, is scheduled like any other", () => {
    const first = replay([review("a", 0)]);
    const early = replay([review("a", 0), review("b", 1)]);

    expect(Temporal.Instant.compare(at(1), first?.due ?? start)).toBe(-1);
    expect(early?.reps).toBe(2);
    expect(early?.lastReviewedAt).toEqual(at(1));
    expect(early?.stability).not.toBe(first?.stability);
  });
});

describe("retrievability", () => {
  const card = replay([review("a", 0), review("b", 4)]);

  test("is near 1 right after a review and falls with time", () => {
    if (!card) {
      throw new Error("expected a card");
    }

    const now = retrievabilityOf(card, at(4));
    const later = retrievabilityOf(card, at(30));

    expect(now).toBeCloseTo(1, 4);
    expect(later).toBeLessThan(now);
    expect(later).toBeGreaterThan(0);
  });

  test("a clock before the last review reads as the review time", () => {
    if (!card) {
      throw new Error("expected a card");
    }

    expect(retrievabilityOf(card, at(2))).toBe(retrievabilityOf(card, at(4)));
  });
});
