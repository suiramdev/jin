import { addNote, notesQuery, toCompilableQuery } from "@jin/store";
import { Button, TextField, color, radius, space, type } from "@jin/ui";
import { useQuery } from "@powersync/react";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { useDrizzle } from "@/lib/sync";

/** The scaffold's sample record: written locally, synced through PowerSync. */
export const Notes = ({ accountId }: { accountId: string }) => {
  const drizzle = useDrizzle();
  const { data: notes } = useQuery(toCompilableQuery(notesQuery(drizzle)));
  const [draft, setDraft] = useState("");
  const [resetKey, setResetKey] = useState(0);

  const add = async () => {
    const body = draft.trim();

    if (!body) {
      return;
    }

    await addNote(drizzle, accountId, body);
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
              {new Date(item.created_at).toLocaleString()}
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
