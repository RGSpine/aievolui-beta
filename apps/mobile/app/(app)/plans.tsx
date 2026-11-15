import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  ApiClientError,
  fetchPlansCatalog,
  type PlanCatalogCard,
  type PlansCatalog,
} from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { getAccessToken } from "@/lib/auth";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Segment = "INDIVIDUAL" | "CLINICA";

export default function PlansScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<PlansCatalog | null>(null);
  const [segment, setSegment] = useState<Segment>("INDIVIDUAL");
  const [annual, setAnnual] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const data = await fetchPlansCatalog();
      setCatalog(data);
      if (data.currentPlan === "CONSULTORIO" || data.currentPlan === "CLINICA") {
        setSegment("CLINICA");
      }
      setError(null);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível carregar os planos.");
    } finally {
      setLoading(false);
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

  if (!catalog) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>{error ?? "Catálogo indisponível."}</Text>
      </View>
    );
  }

  const cards = catalog.segments[segment];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Planos e limites</Text>
      <Text style={styles.hint}>
        Seu plano atual: {catalog.currentPlanLabel}
        {catalog.hasActiveSubscription ? " · assinatura ativa" : ""}.
      </Text>
      <Text style={styles.hint}>{catalog.billing.checkoutNote}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.toggleRow}>
        <Pressable
          style={segment === "INDIVIDUAL" ? styles.toggleOn : styles.toggle}
          onPress={() => setSegment("INDIVIDUAL")}
        >
          <Text style={segment === "INDIVIDUAL" ? styles.toggleTextOn : styles.toggleText}>
            Individual
          </Text>
        </Pressable>
        <Pressable
          style={segment === "CLINICA" ? styles.toggleOn : styles.toggle}
          onPress={() => setSegment("CLINICA")}
        >
          <Text style={segment === "CLINICA" ? styles.toggleTextOn : styles.toggleText}>
            Clínica
          </Text>
        </Pressable>
      </View>

      <View style={styles.toggleRow}>
        <Pressable
          style={!annual ? styles.toggleOn : styles.toggle}
          onPress={() => setAnnual(false)}
        >
          <Text style={!annual ? styles.toggleTextOn : styles.toggleText}>Mensal</Text>
        </Pressable>
        <Pressable
          style={annual ? styles.toggleOn : styles.toggle}
          onPress={() => setAnnual(true)}
        >
          <Text style={annual ? styles.toggleTextOn : styles.toggleText}>Anual</Text>
        </Pressable>
      </View>

      {cards.map((card) => (
        <PlanCardView
          key={card.id}
          card={card}
          annual={annual}
          current={catalog.currentPlan === card.id}
          expanded={expandedId === card.id}
          onToggle={() => setExpandedId((id) => (id === card.id ? null : card.id))}
          styles={styles}
        />
      ))}

      <Pressable
        style={styles.primary}
        onPress={() => void Linking.openURL(catalog.billing.subscriptionUrl)}
      >
        <Text style={styles.primaryText}>Assinar ou gerenciar no site</Text>
      </Pressable>
    </ScrollView>
  );
}

function PlanCardView({
  card,
  annual,
  current,
  expanded,
  onToggle,
  styles,
}: {
  card: PlanCatalogCard;
  annual: boolean;
  current: boolean;
  expanded: boolean;
  onToggle: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const price = annual
    ? `R$ ${card.annualPerMonth}/mês · R$ ${card.annualTotal}/ano`
    : `R$ ${card.monthly}/mês`;
  const preview = card.features.slice(0, expanded ? undefined : 4);

  return (
    <View style={[styles.card, card.featured ? styles.cardFeatured : null]}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{card.name}</Text>
        {current ? <Text style={styles.badge}>Atual</Text> : null}
        {card.featured && !current ? <Text style={styles.badgeSoft}>Popular</Text> : null}
      </View>
      <Text style={styles.price}>{price}</Text>
      {preview.map((feature) => (
        <Text key={feature} style={styles.feature}>
          · {feature}
        </Text>
      ))}
      {card.features.length > 4 ? (
        <Pressable onPress={onToggle}>
          <Text style={styles.more}>
            {expanded ? "Ver menos" : `Ver mais ${card.features.length - 4} itens`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 20, paddingBottom: 48, gap: 8 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    empty: { color: t.mutedForeground },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    hint: { fontSize: 13, color: t.mutedForeground, lineHeight: 18 },
    error: { color: t.destructive },
    toggleRow: { flexDirection: "row" as const, gap: 8, marginTop: 8 },
    toggle: {
      flex: 1,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    toggleOn: {
      flex: 1,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.primary,
    },
    toggleText: { color: t.foreground, fontWeight: "700" as const },
    toggleTextOn: { color: t.primaryForeground, fontWeight: "700" as const },
    card: {
      marginTop: 10,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 4,
    },
    cardFeatured: { borderColor: t.primary },
    cardHeader: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
      marginBottom: 2,
    },
    cardTitle: { fontSize: 17, fontWeight: "800" as const, color: t.foreground, flex: 1 },
    badge: {
      fontSize: 11,
      fontWeight: "700" as const,
      color: t.primaryForeground,
      backgroundColor: t.primary,
      overflow: "hidden" as const,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    badgeSoft: {
      fontSize: 11,
      fontWeight: "700" as const,
      color: t.primary,
      backgroundColor: `${t.primary}18`,
      overflow: "hidden" as const,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    price: { fontSize: 15, fontWeight: "700" as const, color: t.foreground, marginBottom: 6 },
    feature: { fontSize: 13, color: t.mutedForeground, lineHeight: 18 },
    more: { marginTop: 6, color: t.primary, fontWeight: "600" as const },
    primary: {
      marginTop: 16,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
