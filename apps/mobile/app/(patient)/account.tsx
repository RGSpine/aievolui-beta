import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ApiClientError } from "@/lib/api-client";
import { signOut } from "@/lib/auth";
import {
  fetchPatientProfile,
  updatePatientProfile,
  type PatientProfile,
} from "@/lib/patient-api";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function PatientAccountScreen() {
  const styles = useThemedStyles(createStyles);
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const next = await fetchPatientProfile();
      setProfile(next);
      setName(next.name ?? "");
      setPhone(next.phone ?? "");
      setDateOfBirth(next.dateOfBirth ?? "");
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível abrir a conta.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (name.trim().length < 2) {
      setError("Informe seu nome.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 8) {
      setError("Informe um telefone válido.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth.trim())) {
      setError("Nascimento no formato AAAA-MM-DD.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updatePatientProfile({
        name: name.trim(),
        phone: phone.trim(),
        dateOfBirth: dateOfBirth.trim(),
      });
      Alert.alert("Perfil", "Dados guardados. Já pode marcar consultas.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await signOut();
    } finally {
      router.replace("/welcome" as Href);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Sua conta</Text>
      {profile?.email ? <Text style={styles.muted}>{profile.email}</Text> : null}

      {!profile?.profileComplete ? (
        <View style={styles.note}>
          <Ionicons name="information-circle-outline" size={18} color={styles.noteText.color} />
          <Text style={styles.noteText}>
            Complete telefone e nascimento para marcar consultas na vitrine.
          </Text>
        </View>
      ) : null}

      <Text style={styles.label}>Nome completo</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Seu nome"
        placeholderTextColor={styles.muted.color}
      />
      <Text style={styles.label}>Telefone</Text>
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="(11) 99999-9999"
        placeholderTextColor={styles.muted.color}
      />
      <Text style={styles.label}>Nascimento (AAAA-MM-DD)</Text>
      <TextInput
        style={styles.input}
        value={dateOfBirth}
        onChangeText={setDateOfBirth}
        placeholder="1990-01-31"
        placeholderTextColor={styles.muted.color}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.primary} disabled={busy} onPress={() => void save()}>
        <Text style={styles.primaryText}>{busy ? "Guardando…" : "Guardar"}</Text>
      </Pressable>

      <Text style={styles.body}>
        O Mapa de Saúde guarda consultas, relatos e o assistente na sua conta — nada fica numa
        cópia offline no aparelho.
      </Text>

      <Pressable style={styles.button} disabled={busy} onPress={() => void logout()}>
        <Text style={styles.buttonText}>{busy ? "Saindo…" : "Sair"}</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 20, gap: 10, paddingBottom: 40 },
    center: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.background,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    muted: { fontSize: 14, color: t.mutedForeground },
    note: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      gap: 8,
      backgroundColor: `${t.warning}14`,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: `${t.warning}55`,
      padding: 12,
    },
    noteText: { flex: 1, color: t.foreground, fontSize: 13, lineHeight: 18 },
    label: { fontSize: 13, fontWeight: "700" as const, color: t.mutedForeground, marginTop: 4 },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      color: t.foreground,
      paddingHorizontal: 12,
      minHeight: clinicalCalmTouch.minSizePx,
      fontSize: 16,
    },
    primary: {
      marginTop: 6,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    body: { fontSize: 14, lineHeight: 20, color: t.mutedForeground, marginTop: 8 },
    button: {
      backgroundColor: t.destructive,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    buttonText: { color: "#ffffff", fontWeight: "700" as const },
    error: { color: t.destructive, fontSize: 13 },
  };
}
