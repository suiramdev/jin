import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  mock,
  spyOn,
  test,
} from "bun:test";

import { LogLevels } from "@powersync/common";
import type {
  CommonPowerSyncDatabase,
  PowerSyncLogger,
} from "@powersync/common";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";

import { SyncProvider } from "./sync";

const OPEN_TIMEOUT_MS = 15_000;

const openingDatabase = (logger: PowerSyncLogger) => {
  const ready = Promise.withResolvers<null>();

  const waitForReady = async () => {
    await ready.promise;
  };

  const close = mock(waitForReady);

  const abandon = mock();

  const database: Pick<
    CommonPowerSyncDatabase,
    "waitForReady" | "disconnect" | "close"
  > = { waitForReady, disconnect: () => Promise.resolve(), close };

  return { logger, ready, close, abandon, database };
};

let opened: ReturnType<typeof openingDatabase>[] = [];

const open = (_accountId: string, logger: PowerSyncLogger) => {
  const opening = openingDatabase(logger);

  opened.push(opening);

  // SAFETY: SyncProvider only calls waitForReady, disconnect and close; the children never query it.
  return {
    database: opening.database as CommonPowerSyncDatabase,
    abandon: opening.abandon,
  };
};

const opening = (index: number) => {
  const found = opened[index];

  if (!found) {
    throw new Error(`No database was opened at ${index}.`);
  }

  return found;
};

const Failed = ({ onRetry }: { onRetry: () => void }) => (
  <button
    type="button"
    className="cursor-pointer select-none"
    onClick={onRetry}
  >
    Try again
  </button>
);

let container: HTMLElement;
let root: Root;

const show = () =>
  act(() =>
    root.render(
      <SyncProvider
        accountId="account"
        open={open}
        opening={<p>Opening</p>}
        failed={Failed}
      >
        <p>Words</p>
      </SyncProvider>
    )
  );

const shown = () => container.textContent;

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

const retry = () => act(() => container.querySelector("button")?.click());

beforeEach(() => {
  jest.useFakeTimers();

  opened = [];

  container = document.createElement("div");

  document.body.append(container);

  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());

  container.remove();

  jest.useRealTimers();

  mock.restore();
});

describe("SyncProvider", () => {
  test("lets the learner in once the database opens", async () => {
    await show();

    expect(shown()).toBe("Opening");

    await act(() => opening(0).ready.resolve(null));

    expect(shown()).toBe("Words");
  });

  test("lets the learner in when the database opens after the timeout", async () => {
    await show();

    await wait(OPEN_TIMEOUT_MS);

    expect(shown()).toBe("Try again");

    await act(() => opening(0).ready.resolve(null));

    expect(shown()).toBe("Words");

    expect(opened).toHaveLength(1);
  });

  test("abandons a hung open and starts a new one when the learner retries", async () => {
    await show();

    await wait(OPEN_TIMEOUT_MS);

    await retry();

    expect(shown()).toBe("Opening");

    expect(opened).toHaveLength(2);

    expect(opening(0).abandon).toHaveBeenCalledTimes(1);

    await act(() => opening(0).ready.resolve(null));

    expect(shown()).toBe("Opening");

    await wait(OPEN_TIMEOUT_MS - 1);

    expect(shown()).toBe("Opening");

    await wait(1);

    expect(shown()).toBe("Try again");
  });

  test("fails fast when PowerSync logs an error while opening", async () => {
    await show();

    await act(() =>
      opening(0).logger.log({
        level: LogLevels.error,
        message: "Error in database or sync worker",
      })
    );

    expect(shown()).toBe("Try again");

    await act(() => opening(0).ready.resolve(null));

    expect(shown()).toBe("Words");
  });

  test("opens a new database when the open failed", async () => {
    await show();

    await act(() =>
      opening(0).ready.reject(new Error("OPFS is not available"))
    );

    expect(shown()).toBe("Try again");

    await retry();

    expect(shown()).toBe("Opening");

    expect(opened).toHaveLength(2);

    expect(opening(0).abandon).toHaveBeenCalledTimes(1);

    await act(() => opening(1).ready.resolve(null));

    expect(shown()).toBe("Words");
  });

  test("closes an open database when the learner leaves", async () => {
    await show();

    await act(() => opening(0).ready.resolve(null));

    await act(() => root.render(<p>Signed out</p>));

    expect(opening(0).close).toHaveBeenCalledTimes(1);

    expect(opening(0).abandon).not.toHaveBeenCalled();
  });

  test("abandons the open and clears its timer when the learner leaves", async () => {
    const started = spyOn(globalThis, "setTimeout");
    const cleared = spyOn(globalThis, "clearTimeout");

    await show();

    const openTimer = started.mock.calls.findIndex(
      ([, ms]) => ms === OPEN_TIMEOUT_MS
    );

    expect(openTimer).not.toBe(-1);

    await act(() => root.render(<p>Signed out</p>));

    expect(cleared).toHaveBeenCalledWith(
      started.mock.results[openTimer]?.value
    );

    expect(opening(0).abandon).toHaveBeenCalledTimes(1);
  });
});
