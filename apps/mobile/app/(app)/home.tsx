import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ApiClientError, fetchMe, type MeProfile } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { getMobilePlanUsageWarnings } from "@/lib/plan-usage-warnings";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const SHORTCUTS: Array<{
  title: string;
  hint: string;
  href: Href;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { title: "Nova evolução", hint: "Gravar atendimento", href: "/(app)/evolution" as Href, icon: "mic" },
  { title: "Pacientes", hint: "Lista e fichas", href: "/(app)/patients" as Href, icon: "people-outline" },
  { title: "Agenda", hint: "Semana e marcações", href: "/(app)/agenda" as Href, icon: "calendar-outline" },
  { title: "Ester", hint: "Chat clínico e indicações", href: "/(app)/chat" as Href, icon: "chatbubbles-outline" },
  { title: "Documentos", hint: "Gerar e compartilhar", href: "/(app)/documents" as Href, icon: "document-text-outline" },
  { title: "Caixa", hint: "Finanças e catálogo", href: "/(app)/finances" as Href, icon: "wallet-outline" },
  { title: "Estatísticas", hint: "Volume e perfil clínico", href: "/(app)/stats" as Href, icon: "stats-chart-outline" },
  { title: "Dicas de gravação", hint: "Como gravar áudio longo", href: "/(app)/recording-tips" as Href, icon: "bulb-outline" },
  { title: "Suporte", hint: "Feedback e WhatsApp", href: "/(app)/support" as Href, icon: "help-circle-outline" },
  { title: "Planos", hint: "Comparar e assinar no site", href: "/(app)/plans" as Href, icon: "pricetags-outline" },
  { title: "Conta", hint: "Perfil, logo e fiscal", href: "/(app)/profile" as Href, icon: "person-circle-outline" },
];

export default function HomeScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [me, setMe] = useState<MeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    setError(null);
    if (isRefresh) setRefreshing(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      setMe(await fetchMe());
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível abrir o início.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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

  const firstName = me?.name?.trim().split(/\s+/)[0] || "profissional";
  const warnings = me ? getMobilePlanUsageWarnings(me) : [];
  const planLabel = (me?.plan.effective ?? "—").toUpperCase();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.hello}>Olá, {firstName}</Text>
          <Text style={styles.sub}>
            Plano {planLabel}
            {me
              ? ` · ${me.usage.evolutionsUsedThisMonth}/${Number.isFinite(me.usage.evolutionsLimit) ? me.usage.evolutionsLimit : "∞"} evoluções este mês`
              : ""}
          </Text>
        </View>
        <Pressable
          style={styles.switchBtn}
          onPress={() => {
            void import("@/lib/audience").then(({ setPreferredAudience }) =>
              setPreferredAudience("patient").then(() =>
                router.replace("/(patient)" as Href),
              ),
            );
          }}
          accessibilityLabel="Abrir Mapa de Saúde"
        >
          <Text style={styles.switchBtnText}>Mapa</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {warnings.map((warning) => (
        <View key={warning.kind} style={[styles.banner, warning.atLimit && styles.bannerDanger]}>
          <Text style={styles.bannerTitle}>{warning.title}</Text>
          <Text style={styles.bannerBody}>{warning.message}</Text>
          <Pressable onPress={() => router.push("/(app)/plans" as Href)}>
            <Text style={styles.bannerLink}>Ver planos e limites</Text>
          </Pressable>
        </View>
      ))}

      <View style={styles.metrics}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Pacientes</Text>
          <Text style={styles.metricValue}>
            {me?.usage.patientsUsed ?? 0}
            <Text style={styles.metricCap}>
              /{Number.isFinite(me?.usage.patientsLimit ?? NaN) ? me?.usage.patientsLimit : "∞"}
            </Text>
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Áudio / trecho</Text>
          <Text style={styles.metricValue}>
            {me?.plan.limits.maxAudioMinutes ?? "—"}
            <Text style={styles.metricCap}> min</Text>
          </Text>
        </View>
      </View>

      <Text style={styles.section}>Atalhos</Text>
      <View style={styles.grid}>
        {SHORTCUTS.map((item) => (
          <Pressable key={item.title} style={styles.card} onPress={() => router.push(item.href)}>
            <Ionicons name={item.icon} size={22} color={theme.primary} />
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardHint}>{item.hint}</Text>
          </Pressable>
        ))}
      </View>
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
    },
    headerRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
    headerText: { flex: 1, gap: 4 },
    switchBtn: {
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.clinical,
      backgroundColor: `${t.clinical}18`,
      justifyContent: "center" as const,
    },
    switchBtnText: { color: t.clinical, fontWeight: "700" as const, fontSize: 14 },
    hello: { fontSize: 24, fontWeight: "800" as const, color: t.foreground },
    sub: { color: t.mutedForeground, fontSize: 14, lineHeight: 20 },
    error: { color: t.destructive },
    section: { marginTop: 8, fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    banner: {
      backgroundColor: `${t.primary}14`,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: `${t.primary}44`,
      padding: 12,
      gap: 4,
    },
    bannerDanger: {
      backgroundColor: `${t.destructive}12`,
      borderColor: `${t.destructive}44`,
    },
    bannerTitle: { color: t.foreground, fontWeight: "800" as const },
    bannerBody: { color: t.foreground, fontSize: 13, lineHeight: 18 },
    bannerLink: { color: t.primary, fontWeight: "700" as const, marginTop: 4 },
    metrics: { flexDirection: "row" as const, gap: 8 },
    metricCard: {
      flex: 1,
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      gap: 4,
    },
    metricLabel: { color: t.mutedForeground, fontSize: 12 },
    metricValue: { color: t.foreground, fontSize: 22, fontWeight: "800" as const },
    metricCap: { fontSize: 14, fontWeight: "600" as const, color: t.mutedForeground },
    grid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    card: {
      width: "48%" as unknown as number,
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      gap: 4,
      minHeight: clinicalCalmTouch.minSizePx * 1.6,
    },
    cardTitle: { color: t.foreground, fontWeight: "700" as const, fontSize: 14 },
    cardHint: { color: t.mutedForeground, fontSize: 12, lineHeight: 16 },
  };
}
