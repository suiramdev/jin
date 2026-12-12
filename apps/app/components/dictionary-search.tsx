import { openReferenceDb } from "@jin/store/reference";
import { searchDictionary } from "@jin/store/reference/search";
import type { DictionaryMatch } from "@jin/store/reference/search";
import { font } from "@jin/ui/font";
import { TextField } from "@jin/ui/text-field";
import { color, fontSize, space } from "@jin/ui/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

const SHOWN = 5;

/** Tries the dictionary, and credits CC-CEDICT as its licence requires. */
export const DictionarySearch = () => {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<DictionaryMatch[]>([]);

  useEffect(() => {
    let cancelled = false;

    const search = async () => {
      try {
        const found = query.trim()
          ? await searchDictionary(await openReferenceDb(), query, SHOWN)
          : [];

        if (!cancelled) {
          setMatches(found);
        }
      } catch {
        if (!cancelled) {
          setMatches([]);
        }
      }
    };

    void search();

    return () => {
      cancelled = true;
    };
  }, [query]);

  return (
    <View style={styles.container}>
      <TextField
        label="Try the dictionary"
        placeholder="Characters, pinyin or English"
        onChangeText={setQuery}
      />
      {matches.map(({ entry }) => (
        <View key={entry.id} style={styles.match} testID="dictionary-match">
          <Text style={styles.headword}>
            {entry.traditional} {entry.reading.pinyin}
          </Text>
          <Text style={styles.caption} numberOfLines={1}>
            {entry.meanings.join("; ")}
          </Text>
        </View>
      ))}
      <Text style={styles.caption}>
        Dictionary: CC-CEDICT by MDBG, CC BY-SA 4.0
        (creativecommons.org/licenses/by-sa/4.0), adapted for jin.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: space[2], marginTop: space[6] },
  match: { gap: space[1] },
  headword: { ...font.text("400"), fontSize: fontSize.body, color: color.ink },
  caption: {
    ...font.text("400"),
    fontSize: fontSize.footnote,
    color: color.inkSecondary,
  },
});
