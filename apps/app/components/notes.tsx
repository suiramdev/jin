import { NOTES_QUERY, addNote } from "@jin/store/notes";
import type { Note } from "@jin/store/schema";
import { Button } from "@jin/ui/button";
import { TextField } from "@jin/ui/text-field";
import { color, radius, space, type } from "@jin/ui/tokens";
import { usePowerSync, useQuery } from "@powersync/react";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { Temporal } from "temporal-polyfill";

/** The scaffold's sample record: written locally, synced through PowerSync. */
export const Notes = ({ accountId }: { accountId: string }) => {
  const powersync = usePowerSync();
  const { data: notes } = useQuery<Note>(NOTES_QUERY);
  const [draft, setDraft] = useState("");
  const [resetKey, setResetKey] = useState(0);

  const add = async () => {
    const body = draft.trim();

    if (!body) {
      return;
    }

    await addNote(powersync, accountId, body);

    setDraft("");

    setResetKey((key) => key + 1);
  };

  return (
    <View style={styles.container}>
      <View style={styles.composer}>
        <TextField
          label="New note"
          placeholder="Write a note"
          onChangeText={setDraft}
          resetKey={resetKey}
        />
        <Button label="Add note" onPress={add} />
      </View>
      <FlatList
        data={notes}
        keyExtractor={(note) => note.id}
        ListEmptyComponent={
          <Text style={styles.empty}>
            No notes yet. Add one above, online or offline.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.note} testID="note">
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.meta}>
              {item.created_at &&
                Temporal.Instant.from(item.created_at).toLocaleString()}
            </Text>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, gap: space.lg },
  composer: { gap: space.sm, alignItems: "flex-start" },
  note: {
    padding: space.md,
    marginBottom: space.sm,
    borderRadius: radius.md,
    backgroundColor: color.surfaceMuted,
  },
  body: { ...type.body, color: color.text },
  meta: { ...type.caption, color: color.textMuted },
  empty: { ...type.body, color: color.textMuted },
});
