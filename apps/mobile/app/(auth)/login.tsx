import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { signIn } from "@/lib/auth";
import { assertMobileEnv } from "@/lib/config";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function LoginScreen() {
  const styles = useThemedStyles(createStyles);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      assertMobileEnv();
      await signIn(email, password);
      router.replace("/(app)/patients");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha no login.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.card}>
        <Text style={styles.title}>AI.Evolui</Text>
        <Text style={styles.subtitle}>Evoluções clínicas no celular</Text>

        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="E-mail"
          placeholderTextColor={styles.placeholderColor.color}
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          secureTextEntry
          autoComplete="password"
          placeholder="Senha"
          placeholderTextColor={styles.placeholderColor.color}
          value={password}
          onChangeText={setPassword}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={() => void handleLogin()}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={styles.buttonText.color} />
          ) : (
            <Text style={styles.buttonText}>Entrar</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    placeholderColor: { color: t.mutedForeground },
    container: {
      flex: 1,
      justifyContent: "center" as const,
      padding: 24,
      backgroundColor: t.background,
    },
    card: {
      gap: 12,
    },
    title: {
      fontSize: 28,
      fontWeight: "700" as const,
      color: t.foreground,
    },
    subtitle: {
      fontSize: 14,
      color: t.mutedForeground,
      marginBottom: 8,
    },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 14,
      fontSize: 16,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      borderWidth: 1,
      borderColor: t.border,
    },
    button: {
      marginTop: 8,
      backgroundColor: t.primary,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    buttonText: {
      color: t.primaryForeground,
      fontSize: 16,
      fontWeight: "600" as const,
    },
    error: {
      color: t.destructive,
      fontSize: 13,
    },
  };
}
