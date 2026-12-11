import { color } from "@jin/ui/tokens";
import { Stack } from "expo-router";
import { StatusBar, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { UpdatePrompt } from "@/components/update-prompt";
import { AccountProvider } from "@/lib/account";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <AccountProvider>
          <StatusBar barStyle="dark-content" />
          <UpdatePrompt />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: color.surface },
              headerTransparent: false,
            }}
          >
            <Stack.Screen name="index" options={{ title: "jin" }} />
          </Stack>
        </AccountProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
