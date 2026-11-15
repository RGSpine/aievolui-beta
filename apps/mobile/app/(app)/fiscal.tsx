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
  fetchFiscalProfile,
  updateFiscalProfile,
  type FiscalProfile,
  type FiscalRegime,
} from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import {
  CARNE_LEAO_OCCUPATION_OPTIONS,
  FISCAL_REGIME_OPTIONS,
  formatCnpjInput,
  formatCpfInput,
} from "@/lib/fiscal-format";
import { getAccessToken } from "@/lib/auth";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function FiscalScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [planBlocked, setPlanBlocked] = useState(false);
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [profile, setProfile] = useState<FiscalProfile | null>(null);

  const [regime, setRegime] = useState<FiscalRegime>("UNSPECIFIED");
  const [cpf, setCpf] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [occupationCode, setOccupationCode] = useState("");
  const [nfseServiceCode, setNfseServiceCode] = useState("");
  const [nfseIssAliquotaPercent, setNfseIssAliquotaPercent] = useState("2");
  const [issuerRazaoSocial, setIssuerRazaoSocial] = useState("");
  const [issuerInscricaoMunicipal, setIssuerInscricaoMunicipal] = useState("");
  const [issuerCodigoMunicipio, setIssuerCodigoMunicipio] = useState("");
  const [issuerAddressLogradouro, setIssuerAddressLogradouro] = useState("");
  const [issuerAddressNumero, setIssuerAddressNumero] = useState("");
  const [issuerAddressBairro, setIssuerAddressBairro] = useState("");
  const [issuerAddressCidade, setIssuerAddressCidade] = useState("");
  const [issuerAddressUf, setIssuerAddressUf] = useState("");
  const [issuerAddressCep, setIssuerAddressCep] = useState("");

  const apply = useCallback((data: FiscalProfile) => {
    setProfile(data);
    setRegime(data.fiscalRegime);
    setOccupationCode(data.carneLeaoOccupationCode ?? "");
    setNfseServiceCode(data.nfseServiceCode ?? "");
    setNfseIssAliquotaPercent(
      data.nfseIssAliquotaPercent != null ? String(data.nfseIssAliquotaPercent) : "2",
    );
    setIssuerRazaoSocial(data.issuerRazaoSocial ?? "");
    setIssuerInscricaoMunicipal(data.issuerInscricaoMunicipal ?? "");
    setIssuerCodigoMunicipio(data.issuerCodigoMunicipio ?? "");
    setIssuerAddressLogradouro(data.issuerAddressLogradouro ?? "");
    setIssuerAddressNumero(data.issuerAddressNumero ?? "");
    setIssuerAddressBairro(data.issuerAddressBairro ?? "");
    setIssuerAddressCidade(data.issuerAddressCidade ?? "");
    setIssuerAddressUf(data.issuerAddressUf ?? "");
    setIssuerAddressCep(data.issuerAddressCep ?? "");
  }, []);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const data = await fetchFiscalProfile();
      apply(data);
      setPlanBlocked(false);
      setForbidden(false);
      setError(null);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
        setPlanBlocked(true);
        setUpgradeUrl("https://www.aievolui.com.br/dashboard/planos");
        setError(e.message);
        return;
      }
      if (e instanceof ApiClientError && e.code === "FORBIDDEN") {
        setForbidden(true);
        setError(e.message);
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível carregar os dados fiscais.");
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  const isPj = regime === "PJ_SIMPLES" || regime === "PJ_PRESUMIDO";

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const updated = await updateFiscalProfile({
        fiscalRegime: regime,
        professionalCpf: cpf,
        professionalCnpj: cnpj,
        carneLeaoOccupationCode: occupationCode,
        nfseServiceCode,
        nfseIssAliquotaPercent: Number.parseFloat(nfseIssAliquotaPercent),
        issuerRazaoSocial,
        issuerInscricaoMunicipal,
        issuerCodigoMunicipio,
        issuerAddressLogradouro,
        issuerAddressNumero,
        issuerAddressBairro,
        issuerAddressCidade,
        issuerAddressUf,
        issuerAddressCep,
      });
      apply(updated);
      setCpf("");
      setCnpj("");
      Alert.alert("Fiscal", "Dados fiscais guardados.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar.");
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

  if (planBlocked) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Dados fiscais</Text>
        <Text style={styles.hint}>
          Disponível no plano Premium ou superior, para administradores do consultório.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {upgradeUrl ? (
          <Pressable style={styles.primary} onPress={() => void Linking.openURL(upgradeUrl)}>
            <Text style={styles.primaryText}>Ver planos no site</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    );
  }

  if (forbidden) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Dados fiscais</Text>
        <Text style={styles.hint}>{error ?? "Acesso restrito aos administradores."}</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Dados fiscais</Text>
      <Text style={styles.hint}>
        Prepara exportação Receita Saúde (PF) ou NFS-e (PJ). Não substitui contador — valide códigos
        e alíquota ISS com o seu.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.section}>Regime tributário</Text>
      {FISCAL_REGIME_OPTIONS.map((option) => (
        <Pressable
          key={option.value}
          style={[styles.regimeRow, regime === option.value ? styles.regimeOn : null]}
          onPress={() => setRegime(option.value)}
        >
          <Text style={styles.regimeText}>{option.label}</Text>
        </Pressable>
      ))}

      {regime === "PF_CARNE_LEAO" ? (
        <>
          <Text style={styles.label}>
            CPF profissional
            {profile?.professionalCpfMasked && profile.professionalCpfMasked !== "—"
              ? ` (atual: ${profile.professionalCpfMasked})`
              : ""}
          </Text>
          <TextInput
            style={styles.input}
            value={cpf}
            onChangeText={(v) => setCpf(formatCpfInput(v))}
            keyboardType="number-pad"
            placeholder="000.000.000-00"
            placeholderTextColor={theme.mutedForeground}
            autoComplete="off"
          />
          <Text style={styles.label}>Código ocupação Carnê-Leão</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {CARNE_LEAO_OCCUPATION_OPTIONS.map((item) => (
              <Pressable
                key={item.code}
                style={occupationCode === item.code ? styles.chipOn : styles.chip}
                onPress={() => setOccupationCode(item.code)}
              >
                <Text style={occupationCode === item.code ? styles.chipTextOn : styles.chipText}>
                  {item.code} — {item.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}

      {isPj ? (
        <>
          <Text style={styles.label}>
            CNPJ do consultório
            {profile?.professionalCnpjMasked && profile.professionalCnpjMasked !== "—"
              ? ` (atual: ${profile.professionalCnpjMasked})`
              : ""}
          </Text>
          <TextInput
            style={styles.input}
            value={cnpj}
            onChangeText={(v) => setCnpj(formatCnpjInput(v))}
            keyboardType="number-pad"
            placeholder="00.000.000/0000-00"
            placeholderTextColor={theme.mutedForeground}
            autoComplete="off"
          />
          <Text style={styles.label}>Código de serviço NFS-e (LC 116)</Text>
          <TextInput
            style={styles.input}
            value={nfseServiceCode}
            onChangeText={setNfseServiceCode}
            placeholder="04.01"
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Alíquota ISS (%)</Text>
          <TextInput
            style={styles.input}
            value={nfseIssAliquotaPercent}
            onChangeText={setNfseIssAliquotaPercent}
            keyboardType="decimal-pad"
            placeholder="2"
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Razão social</Text>
          <TextInput
            style={styles.input}
            value={issuerRazaoSocial}
            onChangeText={setIssuerRazaoSocial}
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Inscrição municipal</Text>
          <TextInput
            style={styles.input}
            value={issuerInscricaoMunicipal}
            onChangeText={setIssuerInscricaoMunicipal}
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Código município IBGE</Text>
          <TextInput
            style={styles.input}
            value={issuerCodigoMunicipio}
            onChangeText={setIssuerCodigoMunicipio}
            keyboardType="number-pad"
            placeholder="3550308"
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Logradouro</Text>
          <TextInput
            style={styles.input}
            value={issuerAddressLogradouro}
            onChangeText={setIssuerAddressLogradouro}
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Número</Text>
          <TextInput
            style={styles.input}
            value={issuerAddressNumero}
            onChangeText={setIssuerAddressNumero}
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Bairro</Text>
          <TextInput
            style={styles.input}
            value={issuerAddressBairro}
            onChangeText={setIssuerAddressBairro}
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>Cidade</Text>
          <TextInput
            style={styles.input}
            value={issuerAddressCidade}
            onChangeText={setIssuerAddressCidade}
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>UF</Text>
          <TextInput
            style={styles.input}
            value={issuerAddressUf}
            onChangeText={(v) => setIssuerAddressUf(v.toUpperCase().slice(0, 2))}
            maxLength={2}
            autoCapitalize="characters"
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.label}>CEP</Text>
          <TextInput
            style={styles.input}
            value={issuerAddressCep}
            onChangeText={setIssuerAddressCep}
            keyboardType="number-pad"
            placeholder="00000-000"
            placeholderTextColor={theme.mutedForeground}
          />
          <Text style={styles.hint}>
            Certificado digital A1 e chave Notaas ficam na web (Meu Perfil).
          </Text>
          {profile?.webProfileUrl ? (
            <Pressable
              style={styles.linkButton}
              onPress={() => void Linking.openURL(profile.webProfileUrl)}
            >
              <Text style={styles.linkText}>Abrir emissão NFS-e na web</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      <Pressable style={styles.primary} disabled={busy} onPress={() => void save()}>
        <Text style={styles.primaryText}>{busy ? "Guardando…" : "Guardar dados fiscais"}</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 20, paddingBottom: 48, gap: 4 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground, marginBottom: 4 },
    section: {
      marginTop: 16,
      marginBottom: 6,
      fontSize: 15,
      fontWeight: "700" as const,
      color: t.foreground,
    },
    hint: { fontSize: 13, color: t.mutedForeground, marginBottom: 8, lineHeight: 18 },
    error: { color: t.destructive, marginBottom: 8 },
    label: { fontSize: 12, color: t.mutedForeground, marginTop: 10 },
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
    regimeRow: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      padding: 12,
      marginBottom: 8,
      backgroundColor: t.card,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    regimeOn: { borderColor: t.primary, backgroundColor: `${t.primary}14` },
    regimeText: { color: t.foreground, fontSize: 14 },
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
      marginTop: 18,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    linkButton: {
      marginTop: 8,
      backgroundColor: `${t.primary}20`,
      padding: 14,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    linkText: { color: t.primary, fontWeight: "600" as const, textAlign: "center" as const },
  };
}
