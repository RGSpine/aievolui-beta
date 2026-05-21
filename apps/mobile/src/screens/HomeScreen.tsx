import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Session } from "@supabase/supabase-js";
import { fetchMobileSession, isApiConfigured, MobileSessionUser } from "../lib/api";
import { createMobileSupabaseClient } from "../lib/supabase";

type Props = {
  onSignedOut: () => void;
};

export function HomeScreen({ onSignedOut }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<MobileSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const supabase = createMobileSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const current = data.session;

      if (!current) {
        onSignedOut();
        return;
      }

      setSession(current);

      if (!isApiConfigured()) {
        setError("Configure EXPO_PUBLIC_API_URL para validar o backend.");
        return;
      }

      const res = await fetchMobileSession(current);
      setProfile(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar sessão.");
    } finally {
      setLoading(false);
    }
  }, [onSignedOut]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSignOut = async () => {
    const supabase = createMobileSupabaseClient();
    await supabase.auth.signOut();
    onSignedOut();
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Dashboard mobile</Text>
      <Text style={styles.muted}>
        Fundação do app — próximas entregas: pacientes, nova evolução e agenda.
      </Text>

      {profile ? (
        <View style={styles.card}>
          <Text style={styles.label}>Profissional</Text>
          <Text style={styles.value}>{profile.name ?? profile.email}</Text>
          <Text style={styles.label}>Plano</Text>
          <Text style={styles.value}>{profile.plan}</Text>
          <Text style={styles.label}>Profissão</Text>
          <Text style={styles.value}>{profile.profession ?? "—"}</Text>
        </View>
      ) : null}

      {session ? (
        <Text style={styles.mutedSmall}>
          Sessão Supabase ativa · backend{" "}
          {isApiConfigured() ? "conectado" : "não configurado"}
        </Text>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.outlineButton} onPress={() => void load()}>
        <Text style={styles.outlineButtonText}>Atualizar</Text>
      </Pressable>

      <Pressable style={styles.button} onPress={() => void handleSignOut()}>
        <Text style={styles.buttonText}>Sair</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  container: {
    padding: 24,
    gap: 16,
    backgroundColor: "#f8fafc",
    flexGrow: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0f172a",
  },
  muted: {
    fontSize: 15,
    color: "#64748b",
    lineHeight: 22,
  },
  mutedSmall: {
    fontSize: 13,
    color: "#94a3b8",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  label: {
    fontSize: 12,
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 8,
  },
  value: {
    fontSize: 16,
    color: "#0f172a",
    fontWeight: "500",
  },
  error: {
    color: "#dc2626",
    fontSize: 14,
  },
  button: {
    backgroundColor: "#0f172a",
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  outlineButtonText: {
    color: "#334155",
    fontWeight: "600",
  },
});
