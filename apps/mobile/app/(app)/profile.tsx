import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { ApiClientError, fetchMe, type MeProfile } from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import { getAccessToken, signOut } from "@/lib/auth";
import {
  clearIntraUserSession,
  getIntraUserSession,
  setIntraUserSession,
} from "@/lib/intra-user-session";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function ProfileScreen() {
  const styles = useThemedStyles(createStyles);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeIntraId, setActiveIntraId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [pendingAdminId, setPendingAdminId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      setProfile(me);

      const session = await getIntraUserSession();
      const profiles = me.team?.profiles ?? [];
      if (profiles.length === 1) {
        const only = profiles[0]!;
        await setIntraUserSession({ id: only.id });
        setActiveIntraId(only.id);
      } else if (session?.id && profiles.some((p) => p.id === session.id)) {
        setActiveIntraId(session.id);
      } else if (me.team?.requiresSelection) {
        await clearIntraUserSession();
        setActiveIntraId(null);
      }
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function selectMember(profileId: string) {
    await setIntraUserSession({ id: profileId });
    setActiveIntraId(profileId);
    setPendingAdminId(null);
    setPinDraft("");
    Alert.alert("Perfil ativo", "Perfil da equipe selecionado.");
  }

  function selectAdmin(profileId: string, hasPin: boolean) {
    if (!hasPin) {
      Alert.alert(
        "PIN necessário",
        "Defina o PIN deste administrador na web (Meu Perfil → Equipe) antes de usá-lo no app.",
      );
      return;
    }
    setPendingAdminId(profileId);
    setPinDraft("");
  }

  async function confirmAdminPin() {
    if (!pendingAdminId || !/^\d{4,6}$/.test(pinDraft.trim())) {
      Alert.alert("PIN inválido", "Informe o PIN de 4 a 6 dígitos.");
      return;
    }
    await setIntraUserSession({ id: pendingAdminId, pin: pinDraft.trim() });
    setActiveIntraId(pendingAdminId);
    setPendingAdminId(null);
    setPinDraft("");
    Alert.alert("Perfil ativo", "Administrador desbloqueado para esta sessão do app.");
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={styles.loaderColor.color} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Não foi possível carregar o perfil.</Text>
      </View>
    );
  }

  const team = profile.team;
  const showTeam = Boolean(team?.supported && (team.profiles?.length ?? 0) > 0);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Nome</Text>
      <Text style={styles.value}>{profile.name ?? "—"}</Text>
      <Text style={styles.label}>E-mail</Text>
      <Text style={styles.value}>{profile.email ?? "—"}</Text>
      <Text style={styles.label}>Plano</Text>
      <Text style={styles.value}>{profile.plan.effective.toUpperCase()}</Text>

      {showTeam ? (
        <View style={styles.teamBox}>
          <Text style={styles.teamTitle}>Perfil da equipe</Text>
          {team?.requiresSelection && !activeIntraId ? (
            <Text style={styles.teamHint}>
              Selecione um perfil para carregar pacientes e evoluções no app.
            </Text>
          ) : null}
          {team!.profiles.map((p) => {
            const active = p.id === activeIntraId;
            return (
              <Pressable
                key={p.id}
                style={[styles.teamRow, active ? styles.teamRowActive : null]}
                onPress={() => {
                  if (p.role === "ADMIN") {
                    selectAdmin(p.id, p.hasPin);
                  } else {
                    void selectMember(p.id);
                  }
                }}
              >
                <View style={[styles.dot, { backgroundColor: p.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.teamName}>
                    {p.name}
                    {p.isOwner ? " (titular)" : ""}
                  </Text>
                  <Text style={styles.teamMeta}>
                    {p.role === "ADMIN" ? "Admin" : "Membro"}
                    {p.role === "ADMIN" ? (p.hasPin ? " · PIN" : " · sem PIN") : ""}
                    {active ? " · ativo" : ""}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          {pendingAdminId ? (
            <View style={styles.pinBox}>
              <Text style={styles.teamHint}>PIN do administrador</Text>
              <TextInput
                style={styles.pinInput}
                value={pinDraft}
                onChangeText={setPinDraft}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="••••"
                placeholderTextColor="#94a3b8"
              />
              <Pressable style={styles.linkButton} onPress={() => void confirmAdminPin()}>
                <Text style={styles.linkText}>Confirmar PIN</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      <Pressable
        style={styles.linkButton}
        onPress={() => void Linking.openURL(profile.billing.subscriptionUrl)}
      >
        <Text style={styles.linkText}>Gerenciar assinatura na web</Text>
      </Pressable>

      <Pressable
        style={styles.logout}
        onPress={() => {
          void signOut().then(() => router.replace("/login"));
        }}
      >
        <Text style={styles.logoutText}>Sair</Text>
      </Pressable>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    loaderColor: { color: t.primary },
    container: { flex: 1, padding: 20, backgroundColor: t.background },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    emptyText: { color: t.mutedForeground },
    label: { fontSize: 12, color: t.mutedForeground, marginTop: 16 },
    value: { fontSize: 16, color: t.foreground, fontWeight: "500" as const },
    teamBox: {
      marginTop: 28,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 10,
    },
    teamTitle: { fontSize: 15, fontWeight: "700" as const, color: t.foreground },
    teamHint: { fontSize: 13, color: t.mutedForeground, marginBottom: 4 },
    teamRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    teamRowActive: { backgroundColor: `${t.primary}18` },
    dot: { width: 12, height: 12, borderRadius: 6 },
    teamName: { color: t.foreground, fontWeight: "600" as const },
    teamMeta: { color: t.mutedForeground, fontSize: 12, marginTop: 2 },
    pinBox: { marginTop: 8, gap: 8 },
    pinInput: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: t.foreground,
      backgroundColor: t.background,
      letterSpacing: 4,
      fontSize: 18,
    },
    linkButton: {
      marginTop: 32,
      backgroundColor: `${t.primary}20`,
      padding: 14,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    linkText: { color: t.primary, fontWeight: "600" as const, textAlign: "center" as const },
    logout: {
      marginTop: 16,
      padding: 14,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
      alignItems: "center" as const,
    },
    logoutText: { color: t.destructive, fontWeight: "600" as const },
  };
}
