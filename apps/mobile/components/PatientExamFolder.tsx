import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  ApiClientError,
  fetchPatientExams,
  type PatientExamItem,
} from "@/lib/api-client";

type Props = {
  patientId: string;
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

export function PatientExamFolder({ patientId }: Props) {
  const [exams, setExams] = useState<PatientExamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setBlocked(null);
    try {
      setExams(await fetchPatientExams(patientId));
    } catch (e) {
      setExams([]);
      if (e instanceof ApiClientError && e.code === "PLAN_LIMIT") {
        setBlocked(e.message);
      } else {
        setError(e instanceof ApiClientError ? e.message : "Erro ao carregar exames.");
      }
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color="#2563eb" />
      </View>
    );
  }

  if (blocked) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Exames e documentos</Text>
        <Text style={styles.blocked}>{blocked}</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.card}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Exames e documentos ({exams.length})</Text>
      {exams.length === 0 ? (
        <Text style={styles.empty}>Nenhum arquivo na pasta do paciente.</Text>
      ) : (
        exams.map((exam) => (
          <Pressable
            key={exam.id}
            style={styles.row}
            onPress={() => void Linking.openURL(exam.fileUrl)}
          >
            <Text style={styles.rowTitle} numberOfLines={1}>
              {exam.title ?? exam.documentType ?? "Documento"}
            </Text>
            <Text style={styles.rowMeta}>
              {formatDate(exam.createdAt)} · {exam.source === "AI_GENERATED" ? "IA" : "Upload"}
            </Text>
            {exam.aiSummary ? (
              <Text style={styles.summary} numberOfLines={2}>
                {exam.aiSummary}
              </Text>
            ) : null}
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#e2e8f0",
  },
  cardTitle: { fontSize: 13, fontWeight: "700", color: "#475569", textTransform: "uppercase" },
  empty: { color: "#64748b", fontSize: 14 },
  blocked: { color: "#64748b", fontSize: 14, lineHeight: 20 },
  error: { color: "#b91c1c", fontSize: 13 },
  row: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#f1f5f9",
    gap: 2,
  },
  rowTitle: { fontSize: 15, fontWeight: "600", color: "#0f172a" },
  rowMeta: { fontSize: 12, color: "#64748b" },
  summary: { fontSize: 13, color: "#475569", lineHeight: 18 },
});
