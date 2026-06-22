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

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

export default function PatientDetailScreen() {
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
        <ActivityIndicator size="large" color="#2563eb" />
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  title: { fontSize: 22, fontWeight: "800", color: "#0f172a" },
  meta: { fontSize: 14, color: "#64748b" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#e2e8f0",
  },
  cardTitle: { fontSize: 13, fontWeight: "700", color: "#475569", textTransform: "uppercase" },
  body: { fontSize: 15, color: "#334155", lineHeight: 22 },
  bullet: { fontSize: 14, color: "#334155", lineHeight: 20 },
  evoRow: { gap: 4, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#f1f5f9" },
  evoDate: { fontSize: 12, fontWeight: "700", color: "#64748b" },
  evoPreview: { fontSize: 14, color: "#334155" },
  primaryBtn: {
    backgroundColor: "#2563eb",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", textAlign: "center" },
  secondaryBtn: {
    backgroundColor: "#7c3aed",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
  },
  secondaryBtnText: { color: "#fff", fontWeight: "700", textAlign: "center" },
  error: { color: "#b91c1c", textAlign: "center" },
});
