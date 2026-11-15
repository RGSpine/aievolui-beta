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
import {
  ApiClientError,
  fetchPatientDetail,
  togglePatientActionItem,
  updatePatientAgendaColor,
  type PatientDetail,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { PATIENT_AGENDA_COLOR_PALETTE } from "@/lib/patient-agenda-colors";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

function hasPatientMetrics(metrics: {
  eva?: number[];
  peso?: number[];
  amplitude?: number[];
  humor?: string[];
  adesao?: string[];
}): boolean {
  return Boolean(
    metrics.eva?.length ||
      metrics.peso?.length ||
      metrics.amplitude?.length ||
      metrics.humor?.length ||
      metrics.adesao?.length,
  );
}

function metricSeries(
  label: string,
  values: Array<number | string> | undefined,
  unit?: string,
): string[] {
  if (!values?.length) return [];
  const last = values[values.length - 1];
  const suffix = unit ? ` ${unit}` : "";
  const history =
    values.length > 1
      ? ` · hist.: ${values
          .slice(-5)
          .map((v) => `${v}${suffix}`)
          .join(" → ")}`
      : "";
  return [`${label}: ${last}${suffix}${history}`];
}

export default function PatientDetailScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingIndex, setTogglingIndex] = useState<number | null>(null);
  const [colorBusy, setColorBusy] = useState(false);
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

  async function toggleAction(itemIndex: number) {
    if (!patient || togglingIndex != null) return;
    setTogglingIndex(itemIndex);
    try {
      const result = await togglePatientActionItem(patient.id, itemIndex);
      setPatient((prev) =>
        prev
          ? {
              ...prev,
              latestProfessionalActions: prev.latestProfessionalActions
                ? {
                    ...prev.latestProfessionalActions,
                    items: result.items.map((item) => ({
                      label: item.label,
                      completed: item.completed,
                    })),
                  }
                : prev.latestProfessionalActions,
              pendingProfessionalActionsCount: result.items.filter((i) => !i.completed).length,
            }
          : prev,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar a ação.");
    } finally {
      setTogglingIndex(null);
    }
  }

  async function setAgendaColor(color: string | null) {
    if (!patient || colorBusy) return;
    setColorBusy(true);
    try {
      const result = await updatePatientAgendaColor(patient.id, color);
      setPatient((prev) =>
        prev
          ? {
              ...prev,
              agendaColor: result.agendaColor,
              resolvedAgendaColor: result.resolvedAgendaColor,
            }
          : prev,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar a cor.");
    } finally {
      setColorBusy(false);
    }
  }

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

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Cor na agenda</Text>
        <View style={styles.colorRow}>
          <Pressable
            style={[
              styles.colorSwatch,
              styles.colorAuto,
              !patient.agendaColor ? styles.colorSelected : null,
            ]}
            disabled={colorBusy}
            onPress={() => void setAgendaColor(null)}
          >
            <Text style={styles.colorAutoText}>Auto</Text>
          </Pressable>
          {PATIENT_AGENDA_COLOR_PALETTE.map((color) => (
            <Pressable
              key={color}
              style={[
                styles.colorSwatch,
                { backgroundColor: color },
                patient.agendaColor === color ? styles.colorSelected : null,
              ]}
              disabled={colorBusy}
              onPress={() => void setAgendaColor(color)}
            />
          ))}
        </View>
        {patient.resolvedAgendaColor ? (
          <Text style={styles.meta}>Atual: {patient.resolvedAgendaColor}</Text>
        ) : null}
      </View>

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
          <Text style={styles.meta}>Toque para marcar como feito / pendente.</Text>
          {patient.latestProfessionalActions.items.map((item, index) => (
            <Pressable
              key={`${item.label}-${index}`}
              style={styles.actionRow}
              disabled={togglingIndex === index}
              onPress={() => void toggleAction(index)}
            >
              <Text style={styles.actionCheck}>{item.completed ? "☑" : "☐"}</Text>
              <Text
                style={[styles.bullet, item.completed ? styles.actionDone : null, { flex: 1 }]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {patient.latestPatientHandout &&
      (patient.latestPatientHandout.summary || patient.latestPatientHandout.bullets.length > 0) ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Orientações ao paciente</Text>
          {patient.latestPatientHandout.summary ? (
            <Text style={styles.body}>{patient.latestPatientHandout.summary}</Text>
          ) : null}
          {patient.latestPatientHandout.bullets.map((b) => (
            <Text key={b} style={styles.bullet}>
              • {b}
            </Text>
          ))}
        </View>
      ) : null}

      {patient.metrics && hasPatientMetrics(patient.metrics) ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Métricas clínicas</Text>
          <Text style={styles.meta}>Últimos valores registrados na ficha (sem gráfico).</Text>
          {metricSeries("EVA", patient.metrics.eva).map((line) => (
            <Text key={line} style={styles.bullet}>
              {line}
            </Text>
          ))}
          {metricSeries("Peso", patient.metrics.peso, "kg").map((line) => (
            <Text key={line} style={styles.bullet}>
              {line}
            </Text>
          ))}
          {metricSeries("Amplitude", patient.metrics.amplitude).map((line) => (
            <Text key={line} style={styles.bullet}>
              {line}
            </Text>
          ))}
          {metricSeries("Humor", patient.metrics.humor).map((line) => (
            <Text key={line} style={styles.bullet}>
              {line}
            </Text>
          ))}
          {metricSeries("Adesão", patient.metrics.adesao).map((line) => (
            <Text key={line} style={styles.bullet}>
              {line}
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

      <Pressable
        style={styles.outlineBtn}
        onPress={() => router.push(`/patients/${patient.id}/metrics` as Href)}
      >
        <Text style={styles.outlineBtnText}>Evolução visual (métricas)</Text>
      </Pressable>

      <Pressable
        style={styles.outlineBtn}
        onPress={() => router.push(`/patients/${patient.id}/fiscal` as Href)}
      >
        <Text style={styles.outlineBtnText}>Dados fiscais do paciente</Text>
      </Pressable>

      {patient.evolutionCount > 0 ? (
        <Pressable
          style={styles.outlineBtn}
          onPress={() => router.push(`/chat/${patient.id}` as Href)}
        >
          <Text style={styles.outlineBtnText}>Conversar com a Ester</Text>
        </Pressable>
      ) : null}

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
    colorRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    colorSwatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: "transparent",
    },
    colorSelected: { borderColor: t.foreground },
    colorAuto: {
      backgroundColor: t.background,
      borderColor: t.border,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      width: 44,
      borderRadius: 8,
    },
    colorAutoText: { fontSize: 10, fontWeight: "700" as const, color: t.mutedForeground },
    body: { fontSize: 15, color: t.foreground, lineHeight: 22 },
    bullet: { fontSize: 14, color: t.foreground, lineHeight: 20 },
    actionRow: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      gap: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingVertical: 6,
    },
    actionCheck: { fontSize: 18, color: t.primary, lineHeight: 22 },
    actionDone: { color: t.mutedForeground, textDecorationLine: "line-through" as const },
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
    outlineBtn: {
      borderRadius: 10,
      padding: 16,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.primary,
    },
    outlineBtnText: { color: t.primary, fontWeight: "700" as const, textAlign: "center" as const },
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
