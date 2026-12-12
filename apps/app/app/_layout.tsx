import { useFontsReady } from "@jin/ui/font";
import { tabIcon } from "@jin/ui/symbol-icon";
import { color } from "@jin/ui/tokens";
import { NativeTabs } from "expo-router/native-tabs";
import { useCallback, useState } from "react";
import { StatusBar, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { AuthForm } from "@/components/auth-form";
import { DatabaseOpenFailed } from "@/components/database-open-failed";
import { DictionarySearch } from "@/components/dictionary-search";
import { Loading } from "@/components/loading";
import { Splash } from "@/components/splash";
import { UpdatePrompt } from "@/components/update-prompt";
import { AccountProvider, useAccount } from "@/lib/account";
import { SyncProvider } from "@/lib/sync";
import { openSyncedDatabase } from "@/lib/synced-database";

const Tabs = () => (
  <NativeTabs tintColor={color.accent}>
    <NativeTabs.Trigger name="index">
      <NativeTabs.Trigger.Icon {...tabIcon("bolt.fill")} />
      <NativeTabs.Trigger.Label>Practice</NativeTabs.Trigger.Label>
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="vocabulary">
      <NativeTabs.Trigger.Icon {...tabIcon("book.fill")} />
      <NativeTabs.Trigger.Label>Vocabulary</NativeTabs.Trigger.Label>
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="progress">
      <NativeTabs.Trigger.Icon {...tabIcon("chart.bar.fill")} />
      <NativeTabs.Trigger.Label>Progress</NativeTabs.Trigger.Label>
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="profile">
      <NativeTabs.Trigger.Icon {...tabIcon("person.crop.circle.fill")} />
      <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
    </NativeTabs.Trigger>
  </NativeTabs>
);

const DevelopmentSignIn = () => (
  <SafeAreaView style={styles.signIn}>
    <AuthForm />
    <DictionarySearch />
  </SafeAreaView>
);

const App = () => {
  const { account, loading } = useAccount();

  if (loading) {
    return <Loading />;
  }

  if (!account) {
    return <DevelopmentSignIn />;
  }

  return (
    <SyncProvider
      accountId={account.id}
      open={openSyncedDatabase}
      opening={<Loading />}
      failed={DatabaseOpenFailed}
    >
      <Tabs />
    </SyncProvider>
  );
};

export default function RootLayout() {
  const fontsReady = useFontsReady();
  const [launching, setLaunching] = useState(true);
  const launched = useCallback(() => setLaunching(false), []);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <AccountProvider>
          <StatusBar barStyle={launching ? "light-content" : "dark-content"} />
          <UpdatePrompt />
          {fontsReady ? <App /> : null}
          {launching ? <Splash onDone={launched} /> : null}
        </AccountProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  signIn: { flex: 1, padding: 16, backgroundColor: color.ground },
});
