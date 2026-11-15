import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import {
  ApiClientError,
  fetchClinicalChatPatients,
  fetchMe,
  type ClinicalChatPatient,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatDate(iso: string | null): string {
  if (!iso) return "Sem data";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR");
}

export default function ClinicalChatListScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [patients, setPatients] = useState<ClinicalChatPatient[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);
  const [gated, setGated] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => p.name.toLowerCase().includes(q));
  }, [patients, search]);

  const load = useCallback(async (isRefresh = false) => {
    setError(null);
    if (isRefresh) setRefreshing(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      setUpgradeUrl(me.billing.subscriptionUrl);
      const rows = await fetchClinicalChatPatients();
      setGated(false);
      setPatients(rows);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
        setGated(true);
        setPatients([]);
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar o chat clínico.");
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

  if (gated) {
    return (
      <View style={styles.center}>
        <Text style={styles.gateTitle}>Ester</Text>
        <Text style={styles.gateBody}>
          A assistente de chat clínico está disponível no plano Premium. A assinatura é concluída no
          site, sem compra dentro do app.
        </Text>
        {upgradeUrl ? (
          <Pressable style={styles.primaryBtn} onPress={() => void Linking.openURL(upgradeUrl)}>
            <Text style={styles.primaryBtnText}>Ver planos no site</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.intro}>
        Pesquisa e memória clínica por paciente. Só entram pacientes que já têm evolução.
      </Text>
      <Pressable
        style={styles.secondaryBtn}
        onPress={() => router.push("/(app)/chat/recommendations" as Href)}
      >
        <Text style={styles.secondaryBtnText}>Indicações</Text>
      </Pressable>
      <TextInput
        style={styles.search}
        placeholder="Buscar paciente…"
        placeholderTextColor={theme.mutedForeground}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="words"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {search.trim()
              ? "Nenhum paciente encontrado para esta busca."
              : "Nenhum paciente com evolução. Grave uma evolução para conversar com a Ester."}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push(`/chat/${item.id}` as Href)}
          >
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>
              {item.evolutionCount} evolução(ões) · última {formatDate(item.lastVisit)}
            </Text>
            {item.clinicalSummary ? (
              <Text style={styles.summary} numberOfLines={2}>
                {item.clinicalSummary}
              </Text>
            ) : null}
          </Pressable>
        )}
      />
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    center: {
      flex: 1,
      justifyContent: "center" as const,
      alignItems: "center" as const,
      padding: 24,
      backgroundColor: t.background,
      gap: 12,
    },
    intro: {
      color: t.mutedForeground,
      fontSize: 13,
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    secondaryBtn: {
      marginHorizontal: 16,
      marginTop: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    secondaryBtnText: { color: t.foreground, fontWeight: "700" as const },
    search: {
      marginHorizontal: 16,
      marginTop: 8,
      marginBottom: 4,
      backgroundColor: t.card,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      color: t.foreground,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    error: { color: t.destructive, paddingHorizontal: 16 },
    empty: {
      textAlign: "center" as const,
      color: t.mutedForeground,
      marginTop: 48,
      paddingHorizontal: 24,
    },
    row: {
      padding: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      gap: 4,
    },
    name: { fontSize: 16, fontWeight: "600" as const, color: t.foreground },
    meta: { fontSize: 13, color: t.mutedForeground },
    summary: { fontSize: 13, color: t.foreground, marginTop: 4 },
    gateTitle: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    gateBody: { fontSize: 15, color: t.mutedForeground, textAlign: "center" as const, lineHeight: 22 },
    primaryBtn: {
      backgroundColor: t.primary,
      borderRadius: 10,
      paddingHorizontal: 18,
      paddingVertical: 14,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    primaryBtnText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
