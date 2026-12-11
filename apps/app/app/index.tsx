import { Button } from "@jin/ui/button";
import { color, space, type } from "@jin/ui/tokens";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthForm } from "@/components/auth-form";
import { Notes } from "@/components/notes";
import { ReferenceStatus } from "@/components/reference-status";
import { SyncStatus } from "@/components/sync-status";
import { useAccount } from "@/lib/account";
import { SyncProvider } from "@/lib/sync";

export default function Home() {
  const { account, loading, signOut } = useAccount();

  if (loading) {
    return (
      <View style={styles.screen}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!account) {
    return (
      <View style={styles.screen}>
        <AuthForm />
      </View>
    );
  }

  return (
    <SyncProvider accountId={account.id}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.account}>{account.email}</Text>
          <Button label="Sign out" variant="text" onPress={signOut} />
        </View>
        <SyncStatus />
        <ReferenceStatus />
        <Notes accountId={account.id} />
      </View>
    </SyncProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: space.lg,
    gap: space.sm,
    backgroundColor: color.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  account: { ...type.body, color: color.text },
});
