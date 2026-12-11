import { openReferenceDb, referenceRole } from "@jin/store/reference";
import { color, type } from "@jin/ui/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

/** Shows that the reference database opens with FTS5 and which tab owns it on the web. */
export const ReferenceStatus = () => {
  const [state, setState] = useState("Reference data: opening…");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        await openReferenceDb();

        const role = await referenceRole();

        if (!cancelled) {
          setState(
            `Reference data: FTS5 on · ${role === "owner" ? "this tab owns it" : role}`
          );
        }
      } catch (error) {
        if (!cancelled) {
          // SAFETY: openReferenceDb and referenceRole only reject with Errors.
          setState(`Reference data: ${(error as Error).message}`);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Text style={styles.status} testID="reference-status">
      {state}
    </Text>
  );
};

const styles = StyleSheet.create({
  status: { ...type.caption, color: color.textMuted },
});
