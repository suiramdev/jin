import { describe, expect, test } from "bun:test";

import { STROKES, TIMING, strokeProgress } from "./logo-strokes";

describe("the logo's strokes", () => {
  test("follow the spec frame: six strokes, the last lifting at about 2.2 s", () => {
    const seconds = STROKES.map(({ start, end }) => [
      Number(start.toFixed(2)),
      Number(end.toFixed(2)),
    ]);

    expect(seconds).toEqual([
      [0.1, 0.41],
      [0.48, 0.85],
      [0.92, 1.29],
      [1.39, 1.56],
      [1.67, 1.84],
      [1.84, 2.24],
    ]);

    expect(TIMING.written).toBeCloseTo(2.24, 2);
  });

  test("measure their centre lines, so the dash hides the whole stroke", () => {
    const [horizontal] = STROKES;

    expect(horizontal?.length).toBeCloseTo(Math.hypot(905 - 600, 549 - 571), 0);

    for (const stroke of STROKES) {
      expect(stroke.length).toBeGreaterThan(100);
    }
  });

  test("fade out near the end of the 3.4 s loop", () => {
    expect(TIMING.cycle).toBe(3.4);
    expect(TIMING.fade.start).toBeGreaterThan(TIMING.written);
    expect(TIMING.fade.end).toBeLessThan(TIMING.cycle);
  });

  test("progress from 0 before the pen starts to 1 once it lifts", () => {
    expect(strokeProgress(1, 2, 0.5)).toBe(0);
    expect(strokeProgress(1, 2, 1.5)).toBe(0.5);
    expect(strokeProgress(1, 2, 3)).toBe(1);
  });
});
