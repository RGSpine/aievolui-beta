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
import { ApiClientError } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { setHealthProfileId } from "@/lib/health-profile";
import { fetchPatientHome, type PatientHome } from "@/lib/patient-api";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const SECTIONS = [
  { slug: "captar", label: "Registrar consulta", hint: "Áudio de até 6 min e laudos" },
  { slug: "estado", label: "Seu estado", hint: "Panorama e atividades" },
  { slug: "hoje", label: "Como você está hoje", hint: "Água, sono e movimento" },
  { slug: "relato", label: "O que você sentiu", hint: "Diário em suas palavras" },
  { slug: "agenda", label: "Agenda", hint: "Próximas consultas e as já feitas" },
  { slug: "vitrine", label: "Vitrine", hint: "Marcar horário com profissionais" },
  { slug: "consultas", label: "Consultas", hint: "O que foi dito e as orientações" },
  { slug: "linha", label: "Linha do cuidado", hint: "História e com quem compartilhar" },
  { slug: "perguntas", label: "Assistente", hint: "Pergunte sobre o seu mapa" },
] as const;

export default function PatientHomeScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [home, setHome] = useState<PatientHome | null>(null);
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
      setHome(await fetchPatientHome());
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível abrir o mapa.");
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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.headerRow}>
        <Text style={styles.hello}>Olá, {home?.firstName ?? "paciente"}</Text>
        <Pressable onPress={() => router.push("/(patient)/account" as Href)}>
          <Text style={styles.link}>Conta</Text>
        </Pressable>
      </View>
      <Text style={styles.sub}>
        Mapa de {home?.activeProfileName ?? "sua saúde"}. Isto organiza o que você viveu. Não
        substitui uma consulta.
      </Text>
      {home && !home.profileComplete ? (
        <Text style={styles.note}>
          Complete telefone e data de nascimento no site para marcar consultas.
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {home && home.profiles.length > 1 ? (
        <View style={styles.profiles}>
          {home.profiles.map((profile) => (
            <Pressable
              key={profile.id}
              style={styles.chip}
              onPress={() => {
                void setHealthProfileId(profile.id).then(() => load(true));
              }}
            >
              <Text style={styles.chipText}>
                {profile.id === home.healthProfileId ? "● " : ""}
                {profile.name}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {SECTIONS.map((section) => (
        <Pressable
          key={section.slug}
          style={styles.card}
          onPress={() =>
            router.push(
              (section.slug === "vitrine"
                ? "/(patient)/vitrine"
                : `/(patient)/section/${section.slug}`) as Href,
            )
          }
        >
          <Text style={styles.cardTitle}>{section.label}</Text>
          <Text style={styles.cardHint}>{section.hint}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 10, paddingBottom: 32 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const, backgroundColor: t.background },
    headerRow: { flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const },
    hello: { fontSize: 24, fontWeight: "800" as const, color: t.foreground },
    link: { color: t.primary, fontWeight: "700" as const, fontSize: 15 },
    sub: { color: t.mutedForeground, fontSize: 14, lineHeight: 20 },
    note: { color: t.warning, fontSize: 13, lineHeight: 18 },
    error: { color: t.destructive },
    profiles: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    chipText: { color: t.foreground, fontSize: 14 },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 16,
      gap: 4,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    cardTitle: { fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    cardHint: { fontSize: 13, color: t.mutedForeground },
  };
}
