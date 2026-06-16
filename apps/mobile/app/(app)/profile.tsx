import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { ApiClientError, fetchMe, type MeProfile } from "@/lib/api-client";
import { getAccessToken, signOut } from "@/lib/auth";

export default function ProfileScreen() {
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
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text>Não foi possível carregar o perfil.</Text>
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

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#f8fafc" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  label: { fontSize: 12, color: "#64748b", marginTop: 16 },
  value: { fontSize: 16, color: "#0f172a", fontWeight: "500" },
  linkButton: {
    marginTop: 32,
    backgroundColor: "#e0e7ff",
    padding: 14,
    borderRadius: 10,
    minHeight: 48,
    justifyContent: "center",
  },
  linkText: { color: "#1d4ed8", fontWeight: "600", textAlign: "center" },
  logout: {
    marginTop: 16,
    padding: 14,
    borderRadius: 10,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  logoutText: { color: "#b91c1c", fontWeight: "600" },
});
