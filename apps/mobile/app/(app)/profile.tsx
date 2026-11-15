import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { router, type Href } from "expo-router";
import {
  ApiClientError,
  fetchMe,
  removeClinicLogo,
  updateMeProfile,
  uploadClinicLogo,
  type MeProfile,
} from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { professionOptions, type ProfessionValue } from "@/lib/profession-options";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import { getAccessToken, signOut } from "@/lib/auth";
import {
  clearIntraUserSession,
  getIntraUserSession,
  setIntraUserSession,
} from "@/lib/intra-user-session";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function asProfession(value: string | null | undefined): ProfessionValue {
  const found = professionOptions.find((item) => item.value === value);
  return found?.value ?? "Fisioterapeuta";
}

export default function ProfileScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIntraId, setActiveIntraId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [pendingAdminId, setPendingAdminId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [profession, setProfession] = useState<ProfessionValue>("Fisioterapeuta");
  const [councilNumber, setCouncilNumber] = useState("");
  const [officeAddress, setOfficeAddress] = useState("");

  const applyProfile = useCallback((me: MeProfile) => {
    setProfile(me);
    setName(me.name ?? "");
    setPhone(me.phone ?? "");
    setProfession(asProfession(me.profession));
    setCouncilNumber(me.councilNumber ?? "");
    setOfficeAddress(me.officeAddress ?? "");
  }, []);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      applyProfile(me);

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
  }, [applyProfile]);

  useEffect(() => {
    void load();
  }, [load]);

  const councilType =
    professionOptions.find((item) => item.value === profession)?.council ?? "CREFITO";
  const isStudent = profession === "Estudante";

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

  async function save() {
    if (name.trim().length < 2) {
      setError("Informe seu nome completo.");
      return;
    }
    if (!isStudent && !councilNumber.trim()) {
      setError("Informe o número do conselho.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await updateMeProfile({
        name: name.trim(),
        phone: phone.trim(),
        profession,
        councilType,
        councilNumber: councilNumber.trim(),
        officeAddress: officeAddress.trim(),
      });
      applyProfile(updated);
      Alert.alert("Perfil", "Dados salvos.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function pickLogo() {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["image/png", "image/jpeg", "image/webp", "image/gif"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets?.[0]?.uri) return;
    const asset = picked.assets[0];
    if ((asset.size ?? 0) > 2 * 1024 * 1024) {
      Alert.alert("Logo", "Use uma imagem de até 2 MB.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("clinicLogo", {
        uri: asset.uri,
        name: asset.name ?? "logo.png",
        type: asset.mimeType ?? "image/png",
      } as unknown as Blob);
      const result = await uploadClinicLogo(fd);
      setProfile((prev) =>
        prev ? { ...prev, clinicLogoUrl: result.clinicLogoUrl } : prev,
      );
      Alert.alert("Logo", "Logo atualizada.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar a logo.");
    } finally {
      setBusy(false);
    }
  }

  async function clearLogo() {
    setBusy(true);
    setError(null);
    try {
      await removeClinicLogo();
      setProfile((prev) => (prev ? { ...prev, clinicLogoUrl: null } : prev));
      Alert.alert("Logo", "Logo removida.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível remover a logo.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Conta</Text>
      <Text style={styles.label}>E-mail</Text>
      <Text style={styles.value}>{profile.email ?? "—"}</Text>
      <Text style={styles.label}>Plano</Text>
      <Text style={styles.value}>{profile.plan.effective.toUpperCase()}</Text>

      <Text style={styles.section}>Logo do consultório</Text>
      <Text style={styles.hint}>
        Usada em PDFs e documentos. PNG, JPEG, WebP ou GIF até 2 MB.
      </Text>
      {profile.clinicLogoUrl ? (
        <Image
          source={{ uri: profile.clinicLogoUrl }}
          style={styles.logoPreview}
          resizeMode="contain"
        />
      ) : (
        <Text style={styles.value}>Nenhuma logo carregada.</Text>
      )}
      <View style={styles.logoActions}>
        <Pressable style={styles.secondary} disabled={busy} onPress={() => void pickLogo()}>
          <Text style={styles.secondaryText}>
            {profile.clinicLogoUrl ? "Substituir logo" : "Carregar logo"}
          </Text>
        </Pressable>
        {profile.clinicLogoUrl ? (
          <Pressable style={styles.secondary} disabled={busy} onPress={() => void clearLogo()}>
            <Text style={styles.secondaryText}>Remover</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.section}>Dados profissionais</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Nome</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Nome completo"
        placeholderTextColor={theme.mutedForeground}
      />

      <Text style={styles.label}>Telefone</Text>
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="(11) 99999-9999"
        placeholderTextColor={theme.mutedForeground}
      />

      <Text style={styles.label}>Profissão</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {professionOptions.map((item) => (
          <Pressable
            key={item.value}
            style={profession === item.value ? styles.chipOn : styles.chip}
            onPress={() => setProfession(item.value)}
          >
            <Text style={profession === item.value ? styles.chipTextOn : styles.chipText}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.label}>Conselho</Text>
      <Text style={styles.value}>{councilType}</Text>

      {!isStudent ? (
        <>
          <Text style={styles.label}>Número do conselho</Text>
          <TextInput
            style={styles.input}
            value={councilNumber}
            onChangeText={setCouncilNumber}
            placeholder="Registro"
            placeholderTextColor={theme.mutedForeground}
            autoCapitalize="characters"
          />
        </>
      ) : null}

      <Text style={styles.label}>Endereço do consultório</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={officeAddress}
        onChangeText={setOfficeAddress}
        placeholder="Rua, número, cidade"
        placeholderTextColor={theme.mutedForeground}
        multiline
      />

      <Pressable style={styles.primary} disabled={busy} onPress={() => void save()}>
        <Text style={styles.primaryText}>{busy ? "Salvando…" : "Salvar perfil"}</Text>
      </Pressable>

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
                placeholderTextColor={theme.mutedForeground}
              />
              <Pressable style={styles.linkButton} onPress={() => void confirmAdminPin()}>
                <Text style={styles.linkText}>Confirmar PIN</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      <Pressable style={styles.linkButton} onPress={() => router.push("/(app)/stats" as Href)}>
        <Text style={styles.linkText}>Estatísticas</Text>
      </Pressable>

      <Pressable style={styles.linkButton} onPress={() => router.push("/(app)/fiscal" as Href)}>
        <Text style={styles.linkText}>Dados fiscais</Text>
      </Pressable>

      <Pressable style={styles.linkButton} onPress={() => router.push("/(app)/plans" as Href)}>
        <Text style={styles.linkText}>Planos e limites</Text>
      </Pressable>

      <Pressable style={styles.linkButton} onPress={() => router.push("/(app)/support" as Href)}>
        <Text style={styles.linkText}>Suporte & Feedback</Text>
      </Pressable>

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
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 20, paddingBottom: 40, gap: 6 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    emptyText: { color: t.mutedForeground },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground, marginBottom: 4 },
    section: {
      marginTop: 18,
      marginBottom: 4,
      fontSize: 16,
      fontWeight: "700" as const,
      color: t.foreground,
    },
    hint: { fontSize: 13, color: t.mutedForeground, marginBottom: 8 },
    logoPreview: {
      width: "100%" as const,
      height: 96,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      marginBottom: 8,
    },
    logoActions: { flexDirection: "row" as const, gap: 8, flexWrap: "wrap" as const },
    secondary: {
      flexGrow: 1,
      backgroundColor: `${t.primary}18`,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: 12,
    },
    secondaryText: { color: t.primary, fontWeight: "700" as const },
    label: { fontSize: 12, color: t.mutedForeground, marginTop: 10 },
    value: { fontSize: 16, color: t.foreground, fontWeight: "500" as const },
    error: { color: t.destructive, marginTop: 4 },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      fontSize: 16,
      marginTop: 4,
    },
    multiline: { minHeight: 88, textAlignVertical: "top" as const, paddingTop: 12 },
    row: { flexDirection: "row" as const, gap: 8, paddingVertical: 6 },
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
    primary: {
      marginTop: 14,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    teamBox: {
      marginTop: 24,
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
      marginTop: 16,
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
