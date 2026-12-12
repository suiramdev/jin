/** The hand-drawn 进, vectorised from Marius's artwork, as Doop's Logo component draws it. */
export const LOGO = {
  viewBox: "297 313 662 639",
  aspectRatio: 662 / 639,
  transform: "translate(0 1254) scale(0.1 -0.1)",
  path: "M7460 9304 c-332 -49 -510 -252 -509 -579 0 -111 15 -192 77 -420 65 -235 110 -511 127 -771 7 -102 7 -102 -57 -113 -69 -13 -405 -55 -508 -65 l-65 -6 -1 212 c-2 533 -104 838 -341 1017 -279 211 -636 212 -837 1 -153 -161 -178 -386 -76 -707 193 -606 105 -1465 -233 -2268 -54 -128 -76 -212 -77 -287 -3 -421 581 -625 912 -320 193 179 363 584 494 1180 l38 172 112 0 c61 0 225 5 364 11 139 5 255 8 258 4 7 -7 -13 -428 -33 -675 -20 -249 -59 -595 -98 -875 -33 -229 -33 -229 -97 -242 -634 -129 -1263 -148 -1669 -53 -366 86 -598 261 -651 489 -9 39 -11 101 -6 225 10 240 -10 313 -114 417 -245 246 -770 180 -1082 -138 -207 -210 -339 -542 -313 -782 53 -474 331 -862 840 -1168 713 -429 1606 -541 2818 -352 1455 226 2312 655 2645 1324 212 424 97 848 -253 940 -175 45 -340 -4 -535 -161 -159 -128 -300 -228 -378 -268 -34 -17 -34 -17 -28 46 7 69 22 542 32 994 l6 291 117 7 c326 19 514 89 666 247 320 335 177 853 -270 981 -87 24 -295 32 -439 15 -69 -8 -69 -8 -63 95 4 57 20 228 37 381 54 500 33 698 -94 890 -140 211 -456 349 -716 311z M4085 7936 c-296 -70 -492 -302 -512 -606 -22 -348 261 -781 596 -911 84 -33 229 -38 318 -10 392 119 572 683 358 1126 -95 197 -260 337 -460 390 -85 23 -227 28 -300 11z",
} as const;

type Point = readonly [number, number];

type Easing = readonly [number, number, number, number];

/** One pen stroke of the logo: a centre line wide enough to uncover its part of the glyph. */
export interface Stroke {
  d: string;
  width: number;
  clip?: { x: number; y: number; width: number; height: number };
  /** Seconds into the cycle when the pen starts and lifts. */
  start: number;
  end: number;
  /** The cubic-bezier the pen moves with, as Doop's keyframes write it. */
  easing: Easing;
  length: number;
}

const CYCLE = 3.4;

const at = (percent: number) => (CYCLE * percent) / 100;

const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;

  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

const cubicLength = (from: Point, c1: Point, c2: Point, to: Point) => {
  const steps = 64;
  let length = 0;
  let previous = from;

  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;

    const point: Point = [
      bezier(from[0], c1[0], c2[0], to[0], t),
      bezier(from[1], c1[1], c2[1], to[1], t),
    ];

    length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);

    previous = point;
  }

  return length;
};

const pathLength = (d: string) => {
  const numbers = d.match(/-?\d+(?:\.\d+)?/gu)?.map(Number) ?? [];
  const [x = 0, y = 0, ...rest] = numbers;
  let current: Point = [x, y];
  let length = 0;

  for (let index = 0; index + 5 < rest.length; index += 6) {
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = rest.slice(
      index,
      index + 6
    );

    const to: Point = [x3, y3];

    length += cubicLength(current, [x1, y1], [x2, y2], to);

    current = to;
  }

  return length;
};

const stroke = (definition: Omit<Stroke, "length">) =>
  ({
    ...definition,
    length: pathLength(definition.d),
  }) satisfies Stroke;

/** The six strokes in stroke order, with the timings of the Doop spec frame `jZdNhDgc-I`. */
export const STROKES: readonly Stroke[] = [
  stroke({
    d: "M600 571 C700 567 800 559 905 549",
    width: 128,
    clip: { x: 648, y: 300, width: 330, height: 660 },
    start: at(3),
    end: at(12),
    easing: [0.55, 0, 0.3, 1],
  }),
  stroke({
    d: "M582 360 C586 450 594 540 586 620 C578 680 566 722 550 760",
    width: 136,
    clip: { x: 290, y: 290, width: 680, height: 490 },
    start: at(14),
    end: at(25),
    easing: [0.5, 0, 0.3, 1],
  }),
  stroke({
    d: "M760 330 C766 450 766 600 760 790",
    width: 136,
    clip: { x: 290, y: 290, width: 680, height: 512 },
    start: at(27),
    end: at(38),
    easing: [0.5, 0, 0.3, 1],
  }),
  stroke({
    d: "M412 486 C420 520 430 560 440 588",
    width: 150,
    start: at(41),
    end: at(46),
    easing: [0.4, 0, 0.4, 1],
  }),
  stroke({
    d: "M410 690 C396 750 400 812 470 850",
    width: 236,
    start: at(49),
    end: at(54),
    easing: [0.5, 0, 1, 1],
  }),
  stroke({
    d: "M470 850 C560 886 690 880 780 852 C850 830 895 795 918 742",
    width: 160,
    start: at(54),
    end: at(66),
    easing: [0.2, 0.55, 0.35, 1],
  }),
];

/**
 * The cycle in seconds (Doop's keyframes are percentages of it), when the last stroke lifts and the
 * logo is written, and the window over which a looping logo fades out before it writes again.
 */
export const TIMING = {
  cycle: CYCLE,
  written: at(66),
  fade: { start: at(88), end: at(97) },
} as const;

/** How far along its stroke the pen is at `time` seconds into the cycle, from 0 to 1, before easing. */
export const strokeProgress = (start: number, end: number, time: number) => {
  "worklet";

  return Math.min(1, Math.max(0, (time - start) / (end - start)));
};
