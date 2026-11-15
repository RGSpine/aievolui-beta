import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  ApiClientError,
  deleteStatsGoal,
  fetchMe,
  fetchStatsOverview,
  saveStatsGoal,
  type StatsOverview,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type ChartView = "daily" | "weekly" | "monthly";

export default function StatsScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [data, setData] = useState<StatsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartView, setChartView] = useState<ChartView>("daily");
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);
  const [goalType, setGoalType] = useState<"WEEKLY" | "MONTHLY">("MONTHLY");
  const [goalTarget, setGoalTarget] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const [overview, me] = await Promise.all([fetchStatsOverview(), fetchMe().catch(() => null)]);
      setData(overview);
      setUpgradeUrl(me?.billing.subscriptionUrl ?? null);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível abrir as estatísticas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveGoal() {
    const target = Number(goalTarget);
    if (!Number.isFinite(target) || target < 1) {
      setError("Informe uma meta válida.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveStatsGoal({ target: Math.round(target), type: goalType });
      setGoalTarget("");
      await load();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
        setError(e.message);
      } else {
        setError(e instanceof Error ? e.message : "Não foi possível salvar a meta.");
      }
    } finally {
      setBusy(false);
    }
  }

  function confirmDeleteGoal(type: "WEEKLY" | "MONTHLY") {
    Alert.alert("Remover meta", `Remover a meta ${type === "WEEKLY" ? "semanal" : "mensal"}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Remover",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              await deleteStatsGoal(type);
              await load();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Não foi possível remover.");
            } finally {
              setBusy(false);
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

  if (!data) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error || "Estatísticas indisponíveis."}</Text>
      </View>
    );
  }

  const d = data.detailed;
  const series =
    chartView === "daily"
      ? d.dailyData.map((row) => ({ label: row.date.slice(5), count: row.count }))
      : chartView === "weekly"
        ? d.weeklyData.map((row) => ({ label: row.week, count: row.count }))
        : d.monthlyData.map((row) => ({ label: row.month, count: row.count }));
  const maxCount = Math.max(1, ...series.map((row) => row.count));
  const unlocked = d.achievements.filter((a) => a.unlocked).slice(0, 6);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Estatísticas</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.row}>
        <View style={styles.card}>
          <Text style={styles.muted}>Evoluções</Text>
          <Text style={styles.metric}>{d.totalEvolutions}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.muted}>Pacientes</Text>
          <Text style={styles.metric}>{d.totalPatients}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.card}>
          <Text style={styles.muted}>Esta semana</Text>
          <Text style={styles.metric}>{d.periodStats.lastWeek}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.muted}>30 dias</Text>
          <Text style={styles.metric}>{d.periodStats.lastMonth}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.muted}>Sequência</Text>
          <Text style={styles.metric}>{d.streaks.currentStreak}d</Text>
        </View>
      </View>

      <Text style={styles.section}>Atendimentos</Text>
      <View style={styles.row}>
        {(["daily", "weekly", "monthly"] as const).map((view) => (
          <Pressable
            key={view}
            style={chartView === view ? styles.chipOn : styles.chip}
            onPress={() => setChartView(view)}
          >
            <Text style={chartView === view ? styles.chipTextOn : styles.chipText}>
              {view === "daily" ? "30 dias" : view === "weekly" ? "Semanas" : "Meses"}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.chart}>
        {series.slice(-12).map((row) => (
          <View key={row.label} style={styles.barCol}>
            <View style={[styles.bar, { height: Math.max(4, (row.count / maxCount) * 96) }]} />
            <Text style={styles.barLabel}>{row.label}</Text>
            <Text style={styles.barCount}>{row.count}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.section}>Metas</Text>
      {data.starterPlus ? (
        <>
          {data.goals.length === 0 ? (
            <Text style={styles.muted}>Nenhuma meta definida.</Text>
          ) : (
            data.goals.map((goal) => (
              <View key={goal.goal.id} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {goal.goal.type === "WEEKLY" ? "Semanal" : "Mensal"} · {goal.goal.target}{" "}
                  atendimentos
                </Text>
                <Text style={styles.muted}>
                  {goal.currentProgress} feitos ({goal.progressPercent}%) · {goal.daysRemaining} dias
                  restantes
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, goal.progressPercent)}%` }]} />
                </View>
                <Pressable disabled={busy} onPress={() => confirmDeleteGoal(goal.goal.type as "WEEKLY" | "MONTHLY")}>
                  <Text style={styles.linkDanger}>Remover</Text>
                </Pressable>
              </View>
            ))
          )}
          <View style={styles.row}>
            <Pressable
              style={goalType === "WEEKLY" ? styles.chipOn : styles.chip}
              onPress={() => setGoalType("WEEKLY")}
            >
              <Text style={goalType === "WEEKLY" ? styles.chipTextOn : styles.chipText}>Semanal</Text>
            </Pressable>
            <Pressable
              style={goalType === "MONTHLY" ? styles.chipOn : styles.chip}
              onPress={() => setGoalType("MONTHLY")}
            >
              <Text style={goalType === "MONTHLY" ? styles.chipTextOn : styles.chipText}>Mensal</Text>
            </Pressable>
          </View>
          <TextInput
            style={styles.input}
            value={goalTarget}
            onChangeText={setGoalTarget}
            keyboardType="number-pad"
            placeholder="Quantidade alvo"
            placeholderTextColor={theme.mutedForeground}
          />
          <Pressable style={styles.primary} disabled={busy} onPress={() => void saveGoal()}>
            <Text style={styles.primaryText}>{busy ? "Salvando…" : "Salvar meta"}</Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.body}>Metas de volume a partir do plano Profissional.</Text>
          {upgradeUrl ? (
            <Pressable onPress={() => void Linking.openURL(upgradeUrl)}>
              <Text style={styles.link}>Ver planos no site</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <Text style={styles.section}>Perfil clínico</Text>
      {data.starterPlus ? (
        data.clinical.topTags.length === 0 ? (
          <Text style={styles.muted}>Ainda sem ramos clínicos nas evoluções.</Text>
        ) : (
          <>
            {data.clinical.mostFrequentTag ? (
              <Text style={styles.body}>
                Foco do mês: {data.clinical.mostFrequentTag}
                {data.clinical.monthTagCount
                  ? ` (${data.clinical.monthTagCount} menções)`
                  : ""}
              </Text>
            ) : null}
            {data.clinical.topTags.slice(0, 5).map((tag) => (
              <View key={tag.tag} style={styles.tagRow}>
                <Text style={styles.tagName}>{tag.tag}</Text>
                <Text style={styles.muted}>{tag.count}</Text>
              </View>
            ))}
          </>
        )
      ) : (
        <View style={styles.card}>
          <Text style={styles.body}>Perfil clínico disponível no plano Profissional ou superior.</Text>
        </View>
      )}

      <Text style={styles.section}>Conquistas</Text>
      {unlocked.length === 0 ? <Text style={styles.muted}>Continue atendendo para desbloquear.</Text> : null}
      {unlocked.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.cardTitle}>
            {item.icon} {item.title}
          </Text>
          <Text style={styles.muted}>{item.description}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 10, paddingBottom: 40 },
    center: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.background,
      padding: 24,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    section: { marginTop: 8, fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    muted: { color: t.mutedForeground, fontSize: 13 },
    body: { color: t.foreground, fontSize: 14, lineHeight: 20 },
    error: { color: t.destructive },
    metric: { color: t.foreground, fontSize: 22, fontWeight: "800" as const },
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    card: {
      flexGrow: 1,
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: t.border,
      gap: 4,
      minWidth: "30%" as unknown as number,
    },
    cardTitle: { color: t.foreground, fontWeight: "700" as const, fontSize: 15 },
    chip: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    chipOn: {
      borderRadius: 999,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: "center" as const,
      backgroundColor: t.primary,
    },
    chipText: { color: t.foreground, fontSize: 13, fontWeight: "700" as const },
    chipTextOn: { color: t.primaryForeground, fontSize: 13, fontWeight: "700" as const },
    chart: {
      flexDirection: "row" as const,
      alignItems: "flex-end" as const,
      gap: 6,
      minHeight: 140,
      paddingVertical: 8,
      overflow: "hidden" as const,
    },
    barCol: { alignItems: "center" as const, gap: 4, flex: 1, minWidth: 22 },
    bar: {
      width: "70%" as unknown as number,
      backgroundColor: t.primary,
      borderRadius: 4,
      minHeight: 4,
    },
    barLabel: { color: t.mutedForeground, fontSize: 9 },
    barCount: { color: t.foreground, fontSize: 10, fontWeight: "700" as const },
    progressTrack: {
      height: 8,
      borderRadius: 999,
      backgroundColor: t.border,
      overflow: "hidden" as const,
      marginTop: 4,
    },
    progressFill: { height: 8, backgroundColor: t.primary },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      fontSize: 16,
    },
    primary: {
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    link: { color: t.primary, fontWeight: "700" as const, marginTop: 6 },
    linkDanger: { color: t.destructive, fontWeight: "700" as const, marginTop: 6 },
    tagRow: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    tagName: { color: t.foreground, fontWeight: "600" as const, flex: 1, paddingRight: 8 },
  };
}
