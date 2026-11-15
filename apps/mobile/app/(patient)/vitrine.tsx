import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { ApiClientError } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import {
  bookPatientVitrineOpening,
  bookPatientVitrineSlot,
  fetchPatientVitrine,
  type VitrineOverview,
  type VitrineProfessional,
} from "@/lib/patient-api";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function brl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function PatientVitrineScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [data, setData] = useState<VitrineOverview | null>(null);
  const [profession, setProfession] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      setError(null);
      if (isRefresh) setRefreshing(true);
      try {
        const token = await getAccessToken();
        if (!token) {
          router.replace("/login");
          return;
        }
        setData(await fetchPatientVitrine({ profession: profession ?? undefined }));
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 401) {
          router.replace("/login");
          return;
        }
        setError(e instanceof Error ? e.message : "Não foi possível abrir a vitrine.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profession],
  );

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  async function bookOpening(pro: VitrineProfessional, startAt: string) {
    if (!data?.profileComplete) {
      Alert.alert(
        "Perfil incompleto",
        "Complete telefone e data de nascimento no site antes de marcar.",
      );
      return;
    }
    const key = `o:${pro.profileId}:${startAt}`;
    setBusyKey(key);
    setError(null);
    try {
      await bookPatientVitrineOpening(pro.profileId, startAt);
      Alert.alert("Consulta marcada", `Horário com ${pro.name} reservado na agenda.`);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível marcar.");
    } finally {
      setBusyKey(null);
    }
  }

  async function bookSlot(pro: VitrineProfessional, slotId: string) {
    if (!data?.profileComplete) {
      Alert.alert(
        "Perfil incompleto",
        "Complete telefone e data de nascimento no site antes de marcar.",
      );
      return;
    }
    const key = `s:${slotId}`;
    setBusyKey(key);
    setError(null);
    try {
      await bookPatientVitrineSlot(slotId);
      Alert.alert("Consulta marcada", `Horário com ${pro.name} reservado.`);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível marcar.");
    } finally {
      setBusyKey(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <Text style={styles.title}>Vitrine</Text>
      <Text style={styles.hint}>
        Profissionais com agenda liberada. A marcação entra na agenda deles e na sua.
      </Text>
      {!data?.profileComplete ? (
        <Text style={styles.note}>
          Complete telefone e data de nascimento no site para poder marcar.
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Pressable
          style={profession == null ? styles.chipOn : styles.chip}
          onPress={() => setProfession(null)}
        >
          <Text style={profession == null ? styles.chipTextOn : styles.chipText}>Todas</Text>
        </Pressable>
        {(data?.professions ?? []).map((item) => (
          <Pressable
            key={item}
            style={profession === item ? styles.chipOn : styles.chip}
            onPress={() => setProfession(item)}
          >
            <Text style={profession === item ? styles.chipTextOn : styles.chipText}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {(data?.professionals.length ?? 0) === 0 ? (
        <Text style={styles.body}>Nenhum profissional com horário neste filtro.</Text>
      ) : null}

      {data?.professionals.map((pro) => (
        <View key={pro.profileId} style={styles.card}>
          <Text style={styles.cardTitle}>{pro.name}</Text>
          <Text style={styles.muted}>
            {[pro.organizationLabel, pro.profession, pro.specialties[0]].filter(Boolean).join(" · ")}
          </Text>
          {pro.city ? (
            <Text style={styles.muted}>
              {[pro.neighborhood, pro.city, pro.state].filter(Boolean).join(", ")}
            </Text>
          ) : null}
          {pro.publicHeadline ? <Text style={styles.body}>{pro.publicHeadline}</Text> : null}
          {pro.averagePrice != null ? (
            <Text style={styles.muted}>Média aproximada {brl(pro.averagePrice)}</Text>
          ) : null}

          {pro.openings.length > 0 ? (
            <View style={styles.slots}>
              <Text style={styles.section}>Horários livres</Text>
              {pro.openings.map((opening) => {
                const key = `o:${pro.profileId}:${opening.startAt}`;
                return (
                  <View key={opening.startAt} style={styles.slotRow}>
                    <Text style={styles.body}>{formatWhen(opening.startAt)}</Text>
                    {pro.agendaOpen ? (
                      <Pressable
                        style={styles.primary}
                        disabled={busyKey === key}
                        onPress={() => void bookOpening(pro, opening.startAt)}
                      >
                        <Text style={styles.primaryText}>
                          {busyKey === key ? "…" : "Marcar"}
                        </Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.muted}>Só por mensagem</Text>
                    )}
                  </View>
                );
              })}
            </View>
          ) : null}

          {pro.slots.length > 0 ? (
            <View style={styles.slots}>
              <Text style={styles.section}>Ofertas publicadas</Text>
              {pro.slots.map((slot) => {
                const key = `s:${slot.id}`;
                return (
                  <View key={slot.id} style={styles.slotRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.body}>{formatWhen(slot.datetime)}</Text>
                      <Text style={styles.muted}>
                        {slot.yieldActive ? "Com desconto · " : ""}
                        {brl(slot.effectivePrice)}
                      </Text>
                    </View>
                    <Pressable
                      style={styles.primary}
                      disabled={busyKey === key}
                      onPress={() => void bookSlot(pro, slot.id)}
                    >
                      <Text style={styles.primaryText}>{busyKey === key ? "…" : "Marcar"}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : null}

          {pro.openings.length === 0 && pro.slots.length === 0 ? (
            <Text style={styles.muted}>Sem horário livre neste período.</Text>
          ) : null}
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
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    hint: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    note: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    error: { color: t.destructive },
    body: { color: t.foreground, fontSize: 14, lineHeight: 20 },
    muted: { color: t.mutedForeground, fontSize: 13 },
    section: { fontWeight: "700" as const, color: t.foreground, marginTop: 4 },
    row: { flexDirection: "row" as const, gap: 8, paddingVertical: 4 },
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
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      gap: 6,
    },
    cardTitle: { color: t.foreground, fontWeight: "800" as const, fontSize: 17 },
    slots: { gap: 8, marginTop: 4 },
    slotRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: 10,
      borderTopWidth: 1,
      borderTopColor: t.border,
      paddingTop: 8,
    },
    primary: {
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 14,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
