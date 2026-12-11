import { color, space, type } from "@jin/ui/tokens";
import { usePowerSync, useStatus } from "@powersync/react";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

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

export const SyncStatus = () => {
  const status = useStatus();
  const pending = usePendingUploads();
  const connection = status.connected ? "Online" : "Offline";

  const queue =
    pending === 0
      ? "everything synced"
      : `${pending} change${pending === 1 ? "" : "s"} waiting to upload`;

  return (
    <Text
      style={styles.status}
      accessibilityLiveRegion="polite"
      testID="sync-status"
    >
      {connection} · {queue}
    </Text>
  );
};

const styles = StyleSheet.create({
  status: {
    ...type.caption,
    color: color.textMuted,
    paddingVertical: space.xs,
  },
});
