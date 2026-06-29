import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { ApiClientError, fetchMe, type MeProfile } from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import { getAccessToken, signOut } from "@/lib/auth";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function ProfileScreen() {
  const styles = useThemedStyles(createStyles);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      setProfile(await fetchMe());
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={styles.loaderColor.color} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Não foi possível carregar o perfil.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Nome</Text>
      <Text style={styles.value}>{profile.name ?? "—"}</Text>
      <Text style={styles.label}>E-mail</Text>
      <Text style={styles.value}>{profile.email ?? "—"}</Text>
      <Text style={styles.label}>Plano</Text>
      <Text style={styles.value}>{profile.plan.effective.toUpperCase()}</Text>

      <Pressable
        style={styles.linkButton}
        onPress={() => void Linking.openURL(profile.billing.subscriptionUrl)}
      >
        <Text style={styles.linkText}>Gerenciar assinatura na web</Text>
      </Pressable>

      <Pressable
        style={styles.logout}
        onPress={() => {
          void signOut().then(() => router.replace("/login"));
        }}
      >
        <Text style={styles.logoutText}>Sair</Text>
      </Pressable>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    loaderColor: { color: t.primary },
    container: { flex: 1, padding: 20, backgroundColor: t.background },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    emptyText: { color: t.mutedForeground },
    label: { fontSize: 12, color: t.mutedForeground, marginTop: 16 },
    value: { fontSize: 16, color: t.foreground, fontWeight: "500" as const },
    linkButton: {
      marginTop: 32,
      backgroundColor: `${t.primary}20`,
      padding: 14,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    linkText: { color: t.primary, fontWeight: "600" as const, textAlign: "center" as const },
    logout: {
      marginTop: 16,
      padding: 14,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
      alignItems: "center" as const,
    },
    logoutText: { color: t.destructive, fontWeight: "600" as const },
  };
}
