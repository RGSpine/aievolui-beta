import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { getAccessToken } from "@/lib/auth";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

const missingSupabaseEnv = !SUPABASE_URL || !SUPABASE_ANON_KEY;
const configError = missingSupabaseEnv
  ? "Variáveis EXPO_PUBLIC_SUPABASE_* ausentes no .env"
  : null;

export default function Index() {
  const [token, setToken] = useState<string | null | undefined>(
    configError ? null : undefined,
  );
  const [bootError, setBootError] = useState<string | null>(configError);

  useEffect(() => {
    if (missingSupabaseEnv) return;

    void getAccessToken()
      .then(setToken)
      .catch((err: unknown) => {
        setBootError(err instanceof Error ? err.message : "Falha ao iniciar sessão");
        setToken(null);
      });
  }, []);

  if (bootError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Erro de configuração</Text>
        <Text style={styles.errorText}>{bootError}</Text>
      </View>
    );
  }

  if (token === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (token) {
    return <Redirect href="/(app)/patients" />;
  }

  return <Redirect href="/login" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#0f172a",
  },
  errorTitle: {
    color: "#fca5a5",
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },
  errorText: {
    color: "#e2e8f0",
    fontSize: 14,
    textAlign: "center",
  },
});
