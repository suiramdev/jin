import { Button } from "@jin/ui/button";
import { TextField } from "@jin/ui/text-field";
import { color, space, type } from "@jin/ui/tokens";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { authClient } from "@/lib/auth-client";

/** Email and password for the scaffold; Sign in with Apple and email OTP come with #4. */
export const AuthForm = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const report = (failure: { message?: string } | null) => {
    setError(
      failure
        ? (failure.message ??
            "Could not sign in. Check your connection and try again.")
        : null
    );
  };

  const signIn = async () => {
    setError(null);

    const response = await authClient.signIn.email({ email, password });

    report(response.error);
  };

  const signUp = async () => {
    setError(null);

    const response = await authClient.signUp.email({
      email,
      password,
      name: email.split("@")[0] ?? email,
    });

    report(response.error);
  };

  return (
    <View style={styles.form}>
      <Text style={styles.title} accessibilityRole="header">
        Sign in to jin
      </Text>
      <TextField label="Email" onChangeText={setEmail} />
      <TextField label="Password" onChangeText={setPassword} secure />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button label="Sign in" onPress={signIn} />
        <Button label="Create account" variant="text" onPress={signUp} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  form: { gap: space.md, alignItems: "flex-start" },
  actions: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  title: { ...type.title, color: color.text },
  error: { ...type.caption, color: color.danger },
});
