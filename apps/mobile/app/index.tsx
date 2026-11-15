import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Redirect, type Href } from "expo-router";
import { getAccessToken } from "@/lib/auth";
import { resolveAudience } from "@/lib/audience";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const missingSupabaseEnv = !SUPABASE_URL || !SUPABASE_ANON_KEY;
const configError = missingSupabaseEnv
  ? "Variáveis EXPO_PUBLIC_SUPABASE_* ausentes no .env"
  : null;

export default function Index() {
  const styles = useThemedStyles(createStyles);
  const [token, setToken] = useState<string | null | undefined>(
    configError ? null : undefined,
  );
  const [audience, setAudience] = useState<"patient" | "professional" | null>(null);
  const [bootError, setBootError] = useState<string | null>(configError);

  useEffect(() => {
    if (missingSupabaseEnv) return;

    void getAccessToken()
      .then(async (next) => {
        if (!next) {
          setToken(null);
          return;
        }
        const who = await resolveAudience();
        setAudience(who);
        setToken(next);
      })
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
        <ActivityIndicator size="large" color={styles.loaderColor.color} />
      </View>
    );
  }

  if (token) {
    if (!audience) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={styles.loaderColor.color} />
        </View>
      );
    }
    return (
      <Redirect href={(audience === "patient" ? "/(patient)" : "/(app)/home") as Href} />
    );
  }

  return <Redirect href={"/welcome" as Href} />;
}

function createStyles(t: MobileTheme) {
  return {
    loaderColor: { color: t.primary },
    center: {
      flex: 1,
      justifyContent: "center" as const,
      alignItems: "center" as const,
      padding: 24,
      backgroundColor: t.background,
    },
    errorTitle: {
      color: t.destructive,
      fontSize: 16,
      fontWeight: "600" as const,
      marginBottom: 8,
    },
    errorText: {
      color: t.foreground,
      fontSize: 14,
      textAlign: "center" as const,
    },
  };
}
