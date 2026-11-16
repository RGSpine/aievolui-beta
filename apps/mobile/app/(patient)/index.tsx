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
import { ApiClientError } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { setHealthProfileId } from "@/lib/health-profile";
import { fetchPatientHome, type PatientHome } from "@/lib/patient-api";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const SECTIONS: Array<{
  slug: string;
  title: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { slug: "captar", title: "Registrar consulta", hint: "Áudio de até 6 min e laudos", icon: "mic-outline" },
  { slug: "estado", title: "Seu estado de saúde", hint: "Panorama e atividades", icon: "pulse-outline" },
  { slug: "hoje", title: "Como você está hoje", hint: "Água, sono e movimento", icon: "sunny-outline" },
  { slug: "cronograma", title: "Cronograma de cuidado", hint: "Vacinas, marcos e pré-natal", icon: "calendar-number-outline" },
  { slug: "relato", title: "O que você sentiu", hint: "Diário em suas palavras", icon: "create-outline" },
  { slug: "agenda", title: "Sua agenda de cuidado", hint: "Próximas consultas e as já feitas", icon: "calendar-outline" },
  { slug: "vitrine", title: "Vitrine", hint: "Marcar horário com profissionais", icon: "storefront-outline" },
  { slug: "consultas", title: "O que foi dito nas consultas", hint: "Orientações do profissional", icon: "document-text-outline" },
  { slug: "linha", title: "Linha do cuidado", hint: "História e com quem compartilhar", icon: "git-branch-outline" },
  { slug: "perguntas", title: "Assistente clínico", hint: "Pergunte sobre o seu mapa", icon: "chatbubbles-outline" },
];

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

  const initials = (home?.firstName ?? "P").trim().slice(0, 1).toUpperCase();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.hero}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={styles.heroText}>
          <Text style={styles.hello}>Olá, {home?.firstName ?? "paciente"}</Text>
          <Text style={styles.heroSub}>
            Mapa de {home?.activeProfileName || "sua saúde"}
            {home?.relationship ? ` · ${home.relationship}` : ""}
          </Text>
        </View>
        <Pressable
          style={styles.iconBtn}
          onPress={() => router.push("/(patient)/account" as Href)}
          accessibilityLabel="Conta"
        >
          <Ionicons name="settings-outline" size={22} color={theme.foreground} />
        </Pressable>
      </View>

      <Text style={styles.disclaimer}>
        Isto organiza o que você viveu. Não substitui uma consulta.
      </Text>

      {home && !home.profileComplete ? (
        <Pressable
          style={styles.note}
          onPress={() => router.push("/(patient)/account" as Href)}
        >
          <Ionicons name="information-circle-outline" size={18} color={theme.warning} />
          <Text style={styles.noteText}>
            Complete telefone e data de nascimento para marcar consultas. Toque aqui.
          </Text>
        </Pressable>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {home && (home.pendingFamilyInvites?.length ?? 0) > 0 ? (
        <View style={styles.note}>
          <Ionicons name="people-outline" size={18} color={theme.clinical} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.noteText}>
              Você tem convite de cuidado compartilhado. Aceite em "Família" no
              mapa da web ou pelo link recebido.
            </Text>
          </View>
        </View>
      ) : null}

      {home && home.profiles.length > 1 ? (
        <View style={styles.profiles}>
          {home.profiles.map((profile) => {
            const active = profile.id === home.healthProfileId;
            const shared = profile.isOwner === false;
            return (
              <Pressable
                key={profile.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  void setHealthProfileId(profile.id).then(() => load(true));
                }}
                accessibilityHint={
                  shared
                    ? `Perfil de ${profile.ownerName ?? "outra conta"}`
                    : undefined
                }
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {active ? "● " : ""}
                  {profile.name}
                  {shared ? " · família" : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Seu mapa</Text>
      <View style={styles.grid}>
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
            <Ionicons name={section.icon} size={22} color={theme.clinical} />
            <Text style={styles.cardTitle}>{section.title}</Text>
            <Text style={styles.cardHint}>{section.hint}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 12, paddingBottom: 36 },
    center: {
      flex: 1,
      justifyContent: "center" as const,
      alignItems: "center" as const,
      backgroundColor: t.background,
    },
    hero: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: t.clinical,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    avatarText: { color: "#ffffff", fontSize: 20, fontWeight: "800" as const },
    heroText: { flex: 1, gap: 2 },
    hello: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    heroSub: { fontSize: 13, color: t.mutedForeground },
    iconBtn: {
      minWidth: clinicalCalmTouch.minSizePx,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    disclaimer: { color: t.mutedForeground, fontSize: 13, lineHeight: 19 },
    note: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      gap: 8,
      backgroundColor: `${t.warning}14`,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: `${t.warning}55`,
      padding: 12,
    },
    noteText: { flex: 1, color: t.foreground, fontSize: 13, lineHeight: 18 },
    error: { color: t.destructive, fontSize: 13 },
    profiles: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 999,
      paddingHorizontal: 14,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    chipActive: { borderColor: t.clinical, backgroundColor: `${t.clinical}18` },
    chipText: { color: t.foreground, fontSize: 14 },
    chipTextActive: { color: t.clinical, fontWeight: "700" as const },
    sectionTitle: {
      marginTop: 4,
      fontSize: 15,
      fontWeight: "700" as const,
      color: t.foreground,
    },
    grid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    card: {
      width: "48%" as unknown as number,
      backgroundColor: t.card,
      borderRadius: 14,
      padding: 14,
      gap: 6,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx * 1.8,
    },
    cardTitle: { fontSize: 14, fontWeight: "700" as const, color: t.foreground },
    cardHint: { fontSize: 12, color: t.mutedForeground, lineHeight: 16 },
  };
}
