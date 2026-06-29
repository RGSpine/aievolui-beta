import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { PatientExamFolder } from "@/components/PatientExamFolder";
import { ApiClientError, fetchPatientDetail, type PatientDetail } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

export default function PatientDetailScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!id) return;
    setError(null);
    if (isRefresh) setRefreshing(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      setPatient(await fetchPatientDetail(id));
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar paciente.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (error || !patient) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Paciente não encontrado."}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <Text style={styles.title}>{patient.name}</Text>
      {patient.age ? <Text style={styles.meta}>Idade: {patient.age}</Text> : null}
      {patient.diagnosis ? <Text style={styles.meta}>Diagnóstico: {patient.diagnosis}</Text> : null}
      <Text style={styles.meta}>
        {patient.evolutionCount} evolução(ões) · última {formatDate(patient.lastVisit)}
      </Text>

      {patient.clinicalSummary ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Resumo clínico</Text>
          <Text style={styles.body}>{patient.clinicalSummary}</Text>
        </View>
      ) : null}

      {patient.clinicalCaseHighlights && patient.clinicalCaseHighlights.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Tópicos do caso</Text>
          {patient.clinicalCaseHighlights.map((h) => (
            <Text key={h} style={styles.bullet}>
              • {h}
            </Text>
          ))}
        </View>
      ) : null}

      {patient.latestProfessionalActions?.items.length ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pontos de ação</Text>
          {patient.latestProfessionalActions.items.map((item) => (
            <Text key={item.label} style={styles.bullet}>
              {item.completed ? "✓ " : "• "}
              {item.label}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Evoluções ({patient.evolutions.length})</Text>
        {patient.evolutions.length === 0 ? (
          <Text style={styles.body}>Nenhuma evolução salva ainda.</Text>
        ) : (
          patient.evolutions.map((evo) => (
            <View key={evo.id} style={styles.evoRow}>
              <Text style={styles.evoDate}>{formatDate(evo.date)}</Text>
              <Text style={styles.evoPreview} numberOfLines={4}>
                {evo.content?.replace(/\s+/g, " ").trim() ?? "—"}
              </Text>
            </View>
          ))
        )}
      </View>

      <PatientExamFolder patientId={patient.id} />

      {patient.evolutionCount > 0 ? (
        <Pressable
          style={styles.secondaryBtn}
          onPress={() =>
            router.push({
              pathname: "/evolution",
              params: {
                linkedPatientId: patient.id,
                linkedPatientName: patient.name,
                copyLast: "1",
              },
            } as Href)
          }
        >
          <Text style={styles.secondaryBtnText}>Continuar da última evolução</Text>
        </Pressable>
      ) : null}

      <Pressable
        style={styles.primaryBtn}
        onPress={() =>
          router.push({
            pathname: "/evolution",
            params: { linkedPatientId: patient.id, linkedPatientName: patient.name },
          } as Href)
        }
      >
        <Text style={styles.primaryBtnText}>Nova evolução para {patient.name}</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 12, paddingBottom: 32 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const, padding: 24 },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    meta: { fontSize: 14, color: t.mutedForeground },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 14,
      gap: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
    },
    cardTitle: {
      fontSize: 13,
      fontWeight: "700" as const,
      color: t.mutedForeground,
      textTransform: "uppercase" as const,
    },
    body: { fontSize: 15, color: t.foreground, lineHeight: 22 },
    bullet: { fontSize: 14, color: t.foreground, lineHeight: 20 },
    evoRow: {
      gap: 4,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
    },
    evoDate: { fontSize: 12, fontWeight: "700" as const, color: t.mutedForeground },
    evoPreview: { fontSize: 14, color: t.foreground },
    primaryBtn: {
      backgroundColor: t.primary,
      borderRadius: 10,
      padding: 16,
      alignItems: "center" as const,
      marginTop: 8,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    primaryBtnText: { color: t.primaryForeground, fontWeight: "700" as const, textAlign: "center" as const },
    secondaryBtn: {
      backgroundColor: t.clinical,
      borderRadius: 10,
      padding: 16,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    secondaryBtnText: { color: t.primaryForeground, fontWeight: "700" as const, textAlign: "center" as const },
    error: { color: t.destructive, textAlign: "center" as const },
  };
}
