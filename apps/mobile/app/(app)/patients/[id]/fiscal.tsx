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
import { router, useLocalSearchParams } from "expo-router";
import {
  ApiClientError,
  fetchPatientFiscal,
  updatePatientFiscal,
  type PatientFiscalSummary,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatCpfInput(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export default function PatientFiscalScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [summary, setSummary] = useState<PatientFiscalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [cpf, setCpf] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [consent, setConsent] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const data = await fetchPatientFiscal(id);
      setSummary(data);
      setConsent(data.hasConsent);
      setForbidden(false);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (
        e instanceof ApiClientError &&
        (e.code === "FORBIDDEN" || e.code === "PLAN_REQUIRED")
      ) {
        setForbidden(true);
        setError(e.message);
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar dados fiscais.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!id) return;
    if ((cpf.replace(/\D/g, "") || payerCpf.replace(/\D/g, "")) && !consent) {
      Alert.alert("Fiscal", "Marque o consentimento para guardar CPF.");
      return;
    }
    setBusy(true);
    try {
      const data = await updatePatientFiscal(id, {
        cpf: cpf.trim() || undefined,
        payerCpf: payerCpf.trim() || undefined,
        fiscalConsent: consent,
      });
      setSummary(data);
      setCpf("");
      setPayerCpf("");
      Alert.alert("Fiscal", "Dados guardados.");
    } catch (e) {
      Alert.alert("Fiscal", e instanceof Error ? e.message : "Falha ao guardar.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (forbidden) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Apenas administradores."}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Dados fiscais</Text>
      <Text style={styles.muted}>
        CPF para Receita Saúde / NFS-e. Só com consentimento. Certificado A1 permanece na web.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {summary?.hasConsent ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Registo atual</Text>
          <Text style={styles.muted}>
            Beneficiário: {summary.cpfMasked}
            {summary.payerCpfMasked !== "—" ? ` · Pagador: ${summary.payerCpfMasked}` : ""}
          </Text>
        </View>
      ) : (
        <Text style={styles.muted}>Ainda sem CPF fiscal neste paciente.</Text>
      )}

      <Text style={styles.label}>CPF do beneficiário</Text>
      <TextInput
        style={styles.input}
        value={cpf}
        onChangeText={(t) => setCpf(formatCpfInput(t))}
        keyboardType="number-pad"
        placeholder="000.000.000-00"
        placeholderTextColor={theme.mutedForeground}
      />
      <Text style={styles.label}>CPF do pagador (opcional)</Text>
      <TextInput
        style={styles.input}
        value={payerCpf}
        onChangeText={(t) => setPayerCpf(formatCpfInput(t))}
        keyboardType="number-pad"
        placeholder="000.000.000-00"
        placeholderTextColor={theme.mutedForeground}
      />
      <Pressable style={styles.toggle} onPress={() => setConsent((v) => !v)}>
        <Text style={styles.toggleText}>
          {consent ? "☑" : "☐"} Consentimento para armazenar dados fiscais (LGPD)
        </Text>
      </Pressable>
      <Pressable style={styles.primary} disabled={busy} onPress={() => void save()}>
        <Text style={styles.primaryText}>{busy ? "A guardar…" : "Guardar"}</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 8, paddingBottom: 40 },
    center: {
      flex: 1,
      justifyContent: "center" as const,
      alignItems: "center" as const,
      padding: 24,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    muted: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    error: { color: t.destructive, textAlign: "center" as const },
    label: { marginTop: 8, fontSize: 12, color: t.mutedForeground },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      color: t.foreground,
      backgroundColor: t.card,
    },
    toggle: { marginTop: 10, paddingVertical: 8 },
    toggleText: { color: t.foreground, fontWeight: "600" as const },
    primary: {
      marginTop: 10,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    card: {
      marginTop: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 4,
    },
    cardTitle: { fontWeight: "700" as const, color: t.foreground },
  };
}
