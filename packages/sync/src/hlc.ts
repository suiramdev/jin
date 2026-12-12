const WALL_DIGITS = 15;
const COUNTER_DIGITS = 4;
const COUNTER_LIMIT = 36 ** COUNTER_DIGITS;

/**
 * A hybrid logical clock timestamp, as text: wall-clock milliseconds, a counter and the writer's
 * node id, each fixed-width except the node. Text order is clock order.
 */
export const HLC_PATTERN = /^\d{15}-[\da-z]{4}-[\da-z]{1,32}$/u;

const format = (wall: number, counter: number, node: string) =>
  `${String(wall).padStart(WALL_DIGITS, "0")}-${counter.toString(36).padStart(COUNTER_DIGITS, "0")}-${node}`;

const parse = (hlc: string) => {
  const [wall = "0", counter = "0"] = hlc.split("-");

  return { wall: Number(wall), counter: Number.parseInt(counter, 36) };
};

/** The wall-clock milliseconds an HLC was written at. */
export const wallOf = (hlc: string) => parse(hlc).wall;

/** The latest of some HLCs, or undefined when there are none. */
export const latestHlc = (hlcs: Iterable<string>) => {
  let latest: string | undefined;

  for (const hlc of hlcs) {
    if (latest === undefined || hlc > latest) {
      latest = hlc;
    }
  }

  return latest;
};

/**
 * The next HLC for a write made at `now` (epoch milliseconds) by `node`, later than `after`: the
 * newest HLC the writer has seen. A device whose clock runs behind still writes after what it saw.
 */
export const nextHlc = ({
  now,
  node,
  after,
}: {
  now: number;
  node: string;
  after?: string | undefined;
}) => {
  const seen = after === undefined ? undefined : parse(after);

  if (seen === undefined || now > seen.wall) {
    return format(now, 0, node);
  }

  return seen.counter + 1 < COUNTER_LIMIT
    ? format(seen.wall, seen.counter + 1, node)
    : format(seen.wall + 1, 0, node);
};
