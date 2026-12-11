import { color } from "@jin/ui";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AccountProvider } from "@/lib/account";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <AccountProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{ contentStyle: { backgroundColor: color.surface } }}
          >
            <Stack.Screen name="index" options={{ title: "jin" }} />
          </Stack>
        </AccountProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
