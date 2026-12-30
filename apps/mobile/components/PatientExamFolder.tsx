import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import { openPatientExamOnDevice } from "@/lib/patient-exam-download";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  patientId: string;
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

export function PatientExamFolder({ patientId }: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [exams, setExams] = useState<PatientExamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const handleOpenExam = useCallback(async (exam: PatientExamItem) => {
    if (openingId) return;
    setOpeningId(exam.id);
    try {
      // Baixa com header Authorization e abre local — JWT nunca vai na URL.
      await openPatientExamOnDevice({
        examId: exam.id,
        fileName: exam.title ?? undefined,
        mimeType: exam.fileType,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível abrir o exame.");
    } finally {
      setOpeningId(null);
    }
  }, [openingId]);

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
        <ActivityIndicator color={theme.primary} />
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
            onPress={() => void handleOpenExam(exam)}
            disabled={openingId !== null}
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

function createStyles(t: MobileTheme) {
  return {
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
    empty: { color: t.mutedForeground, fontSize: 14 },
    blocked: { color: t.mutedForeground, fontSize: 14, lineHeight: 20 },
    error: { color: t.destructive, fontSize: 13 },
    row: {
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
      gap: 2,
    },
    rowTitle: { fontSize: 15, fontWeight: "600" as const, color: t.foreground },
    rowMeta: { fontSize: 12, color: t.mutedForeground },
    summary: { fontSize: 13, color: t.mutedForeground, lineHeight: 18 },
  };
}
