import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  ApiClientError,
  fetchClinicalRecommendations,
  fetchMe,
  type ClinicalRecommendations,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function ClinicalRecommendationsScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [data, setData] = useState<ClinicalRecommendations | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gated, setGated] = useState(false);
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    setError(null);
    if (refresh) setRefreshing(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      setUpgradeUrl(me.billing.subscriptionUrl);
      setData(await fetchClinicalRecommendations(refresh));
      setGated(false);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
        setGated(true);
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível carregar as indicações.");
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
        <Text style={styles.title}>Indicações</Text>
        <Text style={styles.muted}>Disponível no plano Premium, com base no seu perfil clínico.</Text>
        {upgradeUrl ? (
          <Pressable style={styles.primary} onPress={() => void Linking.openURL(upgradeUrl)}>
            <Text style={styles.primaryText}>Ver planos no site</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />
      }
    >
      <Text style={styles.title}>Indicações</Text>
      <Text style={styles.hint}>
        Artigos sugeridos a partir do seu perfil clínico e das conversas recentes com a Ester.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {data?.rationale ? <Text style={styles.body}>{data.rationale}</Text> : null}
      {data?.profileTags?.length ? (
        <Text style={styles.muted}>Foco: {data.profileTags.slice(0, 5).join(" · ")}</Text>
      ) : null}

      <Pressable style={styles.secondary} disabled={refreshing} onPress={() => void load(true)}>
        <Text style={styles.secondaryText}>{refreshing ? "Atualizando…" : "Atualizar agora"}</Text>
      </Pressable>

      {(data?.items.length ?? 0) === 0 ? (
        <Text style={styles.body}>Ainda sem artigos. Continue usando a Ester e as evoluções.</Text>
      ) : null}

      {data?.items.map((item) => (
        <Pressable key={item.id} style={styles.card} onPress={() => void Linking.openURL(item.url)}>
          <Text style={styles.cardTitle}>{item.title}</Text>
          {item.matchedTopic ? <Text style={styles.tag}>{item.matchedTopic}</Text> : null}
          {item.snippet ? <Text style={styles.body} numberOfLines={4}>{item.snippet}</Text> : null}
          <Text style={styles.muted}>
            {[item.source, item.journal, item.year].filter(Boolean).join(" · ")}
          </Text>
        </Pressable>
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
      padding: 24,
      gap: 12,
      backgroundColor: t.background,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    hint: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    muted: { color: t.mutedForeground, fontSize: 13 },
    body: { color: t.foreground, fontSize: 14, lineHeight: 20 },
    error: { color: t.destructive },
    tag: {
      alignSelf: "flex-start" as const,
      backgroundColor: `${t.primary}18`,
      color: t.primary,
      overflow: "hidden" as const,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      fontSize: 12,
      fontWeight: "700" as const,
    },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      gap: 6,
    },
    cardTitle: { color: t.foreground, fontWeight: "700" as const, fontSize: 15 },
    primary: {
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 16,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    secondary: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const },
  };
}
