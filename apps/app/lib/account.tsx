import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import { authClient } from "./auth-client";
import { lastAccount } from "./last-account";
import type { Account } from "./last-account";

interface AccountState {
  account: Account | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AccountContext = createContext<AccountState | null>(null);

/**
 * The account comes from the server session when it is reachable, and from the
 * last one remembered when it is not, so practice never waits on the network.
 * When the server answers with no session, the learner signed out and nothing is remembered.
 */
export const AccountProvider = ({ children }: { children: ReactNode }) => {
  const session = authClient.useSession();

  const [remembered, setRemembered] = useState<Account | null | undefined>(
    undefined
  );

  useEffect(() => {
    void lastAccount.read().then(setRemembered);
  }, []);

  const user = session.data?.user;
  const signedOut = !user && !session.isPending && !session.error;

  if (user && remembered?.id !== user.id) {
    setRemembered({ id: user.id, email: user.email });
  }

  useEffect(() => {
    if (user) {
      void lastAccount.write({ id: user.id, email: user.email });
    } else if (signedOut) {
      void lastAccount.write(null);
    }
  }, [user, signedOut]);

  const signOut = useCallback(async () => {
    await authClient.signOut();

    await lastAccount.write(null);

    setRemembered(null);
  }, []);

  const account = useMemo(() => {
    if (user) {
      return { id: user.id, email: user.email };
    }

    return signedOut ? null : (remembered ?? null);
  }, [user, signedOut, remembered]);

  const loading = remembered === undefined || (session.isPending && !account);

  const value = useMemo(
    () => ({ account, loading, signOut }),
    [account, loading, signOut]
  );

  return <AccountContext value={value}>{children}</AccountContext>;
};

export const useAccount = () => {
  const state = use(AccountContext);

  if (!state) {
    throw new Error("useAccount needs an AccountProvider");
  }

  return state;
};
