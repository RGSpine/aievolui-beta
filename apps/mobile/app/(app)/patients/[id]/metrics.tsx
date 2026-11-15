import { useCallback, useEffect, useMemo, useState } from "react";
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
  createPatientVisualMetric,
  deletePatientVisualMetric,
  fetchPatientVisualMetrics,
  type VisualMetricRow,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

type Series = {
  name: string;
  points: VisualMetricRow[];
  min: number;
  max: number;
};

function groupSeries(rows: VisualMetricRow[]): Series[] {
  const map = new Map<string, VisualMetricRow[]>();
  for (const row of rows) {
    const list = map.get(row.name) ?? [];
    list.push(row);
    map.set(row.name, list);
  }
  return [...map.entries()]
    .map(([name, points]) => {
      const values = points.map((p) => p.value);
      return {
        name,
        points,
        min: Math.min(...values),
        max: Math.max(...values),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

function SparkBars({
  series,
  color,
  track,
}: {
  series: Series;
  color: string;
  track: string;
}) {
  const span = Math.max(series.max - series.min, 1);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 48 }}>
      {series.points.slice(-12).map((p) => {
        const h = 8 + ((p.value - series.min) / span) * 36;
        return (
          <View
            key={p.id}
            style={{
              width: 10,
              height: h,
              borderRadius: 3,
              backgroundColor: color,
              opacity: 0.85,
            }}
          />
        );
      })}
      {series.points.length === 0 ? (
        <View style={{ height: 8, width: 40, borderRadius: 3, backgroundColor: track }} />
      ) : null}
    </View>
  );
}

export default function PatientMetricsScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [rows, setRows] = useState<VisualMetricRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [date, setDate] = useState(todayInput());

  const series = useMemo(() => groupSeries(rows), [rows]);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      setRows(await fetchPatientVisualMetrics(id));
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar métricas.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addMetric() {
    if (!id) return;
    const trimmed = name.trim();
    if (trimmed.length < 1) {
      Alert.alert("Métrica", "Informe o nome (ex.: EVA, Peso).");
      return;
    }
    const num = Number(value.replace(",", "."));
    if (!Number.isFinite(num)) {
      Alert.alert("Métrica", "Informe um valor numérico.");
      return;
    }
    setBusy(true);
    try {
      await createPatientVisualMetric(id, {
        name: trimmed,
        value: num,
        date: date || todayInput(),
      });
      setName("");
      setValue("");
      await load();
    } catch (e) {
      Alert.alert("Métrica", e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(row: VisualMetricRow) {
    Alert.alert("Remover métrica", `${row.name}: ${row.value} em ${formatDate(row.date)}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Remover",
        style: "destructive",
        onPress: () => {
          void (async () => {
            if (!id) return;
            try {
              await deletePatientVisualMetric(id, row.id);
              await load();
            } catch (e) {
              Alert.alert("Métrica", e instanceof Error ? e.message : "Falha ao remover.");
            }
          })();
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Evolução visual</Text>
      <Text style={styles.muted}>
        Pontos de métrica do paciente (mesmos dados da web). Gráficos avançados e IA ficam na web.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.section}>Novo ponto</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Nome (EVA, Peso, Amplitude…)"
        placeholderTextColor={theme.mutedForeground}
      />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={setValue}
        keyboardType="decimal-pad"
        placeholder="Valor"
        placeholderTextColor={theme.mutedForeground}
      />
      <TextInput
        style={styles.input}
        value={date}
        onChangeText={setDate}
        placeholder="Data (AAAA-MM-DD)"
        placeholderTextColor={theme.mutedForeground}
        autoCapitalize="none"
      />
      <Pressable style={styles.primary} disabled={busy} onPress={() => void addMetric()}>
        <Text style={styles.primaryText}>{busy ? "Salvando…" : "Adicionar"}</Text>
      </Pressable>

      <Text style={styles.section}>Séries</Text>
      {series.length === 0 ? (
        <Text style={styles.muted}>Nenhuma métrica registrada.</Text>
      ) : (
        series.map((s) => {
          const last = s.points[s.points.length - 1];
          return (
            <View key={s.name} style={styles.card}>
              <Text style={styles.cardTitle}>{s.name}</Text>
              <Text style={styles.muted}>
                Último: {last.value}
                {last.unit ? ` ${last.unit}` : ""} · {formatDate(last.date)} · {s.points.length}{" "}
                ponto(s)
              </Text>
              <SparkBars series={s} color={theme.primary} track={theme.border} />
              {s.points
                .slice()
                .reverse()
                .slice(0, 8)
                .map((p) => (
                  <Pressable key={p.id} style={styles.row} onLongPress={() => confirmDelete(p)}>
                    <Text style={styles.rowText}>
                      {formatDate(p.date)} · {p.value}
                      {p.unit ? ` ${p.unit}` : ""}
                      {p.isAutoGenerated ? " · IA" : ""}
                    </Text>
                    <Text style={styles.deleteHint}>segurar p/ apagar</Text>
                  </Pressable>
                ))}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 8, paddingBottom: 40 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    section: { marginTop: 14, fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    muted: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    error: { color: t.destructive },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      color: t.foreground,
      backgroundColor: t.card,
      marginTop: 6,
    },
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
      gap: 6,
    },
    cardTitle: { fontWeight: "700" as const, color: t.foreground, fontSize: 16 },
    row: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      alignItems: "center" as const,
      paddingVertical: 6,
      minHeight: 40,
    },
    rowText: { color: t.foreground, fontSize: 13, flex: 1 },
    deleteHint: { color: t.mutedForeground, fontSize: 11 },
  };
}
