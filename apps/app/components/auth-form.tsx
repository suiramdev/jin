import { Button, TextField, color, space, type } from "@jin/ui";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { authClient } from "@/lib/auth-client";

/** Email and password for the scaffold; Sign in with Apple and email OTP come with #4. */
export const AuthForm = () => {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const result =
      mode === "sign-in"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({
            email,
            password,
            name: email.split("@")[0] ?? email,
          });

    if (result.error) {
      setError(
        result.error.message ??
          "Could not sign in. Check your connection and try again."
      );
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.title} accessibilityRole="header">
        {mode === "sign-in" ? "Sign in" : "Create an account"}
      </Text>
      <TextField label="Email" onChangeText={setEmail} />
      <TextField label="Password" onChangeText={setPassword} secure />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button
        label={mode === "sign-in" ? "Sign in" : "Create account"}
        onPress={submit}
      />
      <Button
        label={
          mode === "sign-in"
            ? "No account yet? Create one"
            : "Have an account? Sign in"
        }
        variant="text"
        onPress={() => setMode(mode === "sign-in" ? "sign-up" : "sign-in")}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  form: { gap: space.md, alignItems: "flex-start" },
  title: { ...type.title, color: color.text },
  error: { ...type.caption, color: color.danger },
});
