import { Button } from "@jin/ui/button";
import { font } from "@jin/ui/font";
import { TextField } from "@jin/ui/text-field";
import { color, fontSize, space } from "@jin/ui/tokens";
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
        <Button label="Create account" variant="plain" onPress={signUp} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  form: { gap: space[3] },
  actions: { gap: space[2], marginTop: space[2] },
  title: {
    ...font.rounded("900"),
    fontSize: fontSize.title1,
    color: color.ink,
  },
  error: {
    ...font.text("400"),
    fontSize: fontSize.footnote,
    color: color.accent,
  },
});
