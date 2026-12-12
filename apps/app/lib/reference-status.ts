import { openReferenceDb, referenceRole } from "@jin/store/reference";
import { useEffect, useState } from "react";

/** Whether the reference database opens with FTS5, and on the web which tab owns it. */
export const useReferenceStatus = () => {
  const [state, setState] = useState("Opening…");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        await openReferenceDb();

        const role = await referenceRole();

        if (!cancelled) {
          setState(
            role === "owner" || role === "native" ? "Ready" : `Ready (${role})`
          );
        }
      } catch (error) {
        if (!cancelled) {
          // SAFETY: openReferenceDb and referenceRole only reject with Errors.
          setState(`Unavailable: ${(error as Error).message}`);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
};
