import { usePowerSync, useStatus } from "@powersync/react";
import { useEffect, useState } from "react";

const usePendingUploads = () => {
  const powersync = usePowerSync();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const abort = new AbortController();

    powersync.watch(
      "SELECT count(*) AS count FROM ps_crud",
      [],
      {
        onResult: (counted) =>
          setCount(Number(counted.rows?._array[0]?.count ?? 0)),
      },
      { signal: abort.signal, throttleMs: 100 }
    );

    return () => abort.abort();
  }, [powersync]);

  return count;
};

/** Whether this device is offline, syncing or up to date, and how many changes wait to upload, in a few words. */
export const useSyncStatus = () => {
  const status = useStatus();
  const pending = usePendingUploads();

  if (pending > 0) {
    return `${pending} change${pending === 1 ? "" : "s"} to upload`;
  }

  if (!status.connected) {
    return "Offline";
  }

  return status.hasSynced && !status.dataFlowStatus.downloading
    ? "Up to date"
    : "Syncing";
};
