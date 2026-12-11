import type { Account } from "./last-account";

const KEY = "jin.last-account";

/** Same contract as the native store: a storage failure rejects the promise rather than throwing. */
export const lastAccount = {
  read: () =>
    Promise.try(() => {
      const raw = localStorage.getItem(KEY);

      // SAFETY: only `write` sets this key, with a serialized Account.
      return raw ? (JSON.parse(raw) as Account) : null;
    }),
  write: (account: Account | null) =>
    Promise.try(() => {
      if (account) {
        localStorage.setItem(KEY, JSON.stringify(account));
      } else {
        localStorage.removeItem(KEY);
      }
    }),
};
