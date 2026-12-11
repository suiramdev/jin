import type { Account } from "./last-account";

export type { Account } from "./last-account";

const KEY = "jin.last-account";

/** Same contract as the native store: a storage failure rejects the promise rather than throwing. */
export const lastAccount = {
  read: (): Promise<Account | null> => {
    try {
      const raw = localStorage.getItem(KEY);

      // SAFETY: only `write` sets this key, with a serialized Account.
      return Promise.resolve(raw ? (JSON.parse(raw) as Account) : null);
    } catch (error) {
      return Promise.reject(error);
    }
  },
  write: (account: Account | null): Promise<void> => {
    try {
      if (account) {
        localStorage.setItem(KEY, JSON.stringify(account));
      } else {
        localStorage.removeItem(KEY);
      }

      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error);
    }
  },
};
