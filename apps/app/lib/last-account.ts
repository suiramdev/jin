import * as SecureStore from "expo-secure-store";

export interface Account {
  id: string;
  email: string;
}

const KEY = "jin.last-account";

/** The signed-in account, remembered so the app opens its database offline. */
export const lastAccount = {
  read: async (): Promise<Account | null> => {
    const raw = await SecureStore.getItemAsync(KEY);

    // SAFETY: only `write` sets this key, with a serialized Account.
    return raw ? (JSON.parse(raw) as Account) : null;
  },
  write: (account: Account | null) =>
    account
      ? SecureStore.setItemAsync(KEY, JSON.stringify(account))
      : SecureStore.deleteItemAsync(KEY),
};
