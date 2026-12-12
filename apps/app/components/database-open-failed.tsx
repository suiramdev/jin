import { Button } from "@jin/ui/button";
import { EmptyState } from "@jin/ui/empty-state";
import { IconTile } from "@jin/ui/icon-tile";
import { color } from "@jin/ui/tokens";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAccount } from "@/lib/account";

import { Centered } from "./centered";

const BODY = Platform.select({
  web: "Your browser didn't let jin store anything. Private browsing often does this: open jin in a normal window, then try again.",
  default:
    "jin couldn't open its storage on this iPhone. Try again. If it keeps happening, restart your iPhone.",
});

/**
 * Shown when this device's database will not open, so the learner can try again, or sign out
 * since the tabs, and Profile's Sign out with them, are out of reach.
 */
export const DatabaseOpenFailed = ({ onRetry }: { onRetry: () => void }) => {
  const { signOut } = useAccount();

  return (
    <SafeAreaView style={styles.screen}>
      <Centered>
        <View accessibilityLiveRegion="polite">
          <EmptyState
            icon={
              <IconTile
                symbol="exclamationmark.circle.fill"
                tone="accent"
                size="xl"
                fill="tint"
              />
            }
            title="Couldn't open your words"
            body={BODY}
            actions={
              <>
                <Button label="Try again" onPress={onRetry} />
                <Button label="Sign out" variant="plain" onPress={signOut} />
              </>
            }
          />
        </View>
      </Centered>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
});
