import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import * as Linking from "expo-linking";
import { completeOAuthFromUrl, signOut } from "@/lib/auth";
import { registerMobileAccessSession } from "@/lib/access-session";
import { resolveAudience } from "@/lib/audience";
import { useMobileTheme } from "@/lib/use-mobile-theme";

/**
 * Deep link `aievolui://auth/callback` (ou Expo Go equivalent).
 * Usado se o SO abrir o app fora do `openAuthSessionAsync`.
 */
export default function AuthCallbackScreen() {
  const theme = useMobileTheme();
  const params = useLocalSearchParams();
  const [message, setMessage] = useState("A concluir login Google…");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const url = await Linking.getInitialURL();
        const href =
          url ??
          Linking.createURL("auth/callback", {
            queryParams: Object.fromEntries(
              Object.entries(params).map(([k, v]) => [
                k,
                Array.isArray(v) ? (v[0] ?? "") : String(v ?? ""),
              ]),
            ),
          });
        await completeOAuthFromUrl(href);
        if (cancelled) return;
        const audience = await resolveAudience();
        if (audience === "patient") {
          router.replace("/(patient)" as Href);
          return;
        }
        await registerMobileAccessSession();
        router.replace("/(app)/home" as Href);
      } catch (e) {
        await signOut().catch(() => undefined);
        if (!cancelled) {
          setMessage(e instanceof Error ? e.message : "Falha no login Google.");
          setTimeout(() => router.replace("/welcome" as Href), 1800);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        backgroundColor: theme.background,
        gap: 12,
      }}
    >
      <ActivityIndicator color={theme.primary} />
      <Text style={{ color: theme.foreground, textAlign: "center" }}>{message}</Text>
    </View>
  );
}
