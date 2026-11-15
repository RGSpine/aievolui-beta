import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  ApiClientError,
  createFinanceTransaction,
  fetchFinanceOverview,
  fetchMe,
  fetchPatients,
  type FinanceOverview,
  type PatientSummary,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { FinanceAgentPanel } from "@/components/FinanceAgentPanel";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseReais(raw: string): number | null {
  const normalized = raw.trim().replace(/\./g, "").replace(",", ".");
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

const METHODS = ["PIX", "CASH", "CARD", "TRANSFER"] as const;

export default function FinancesScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gated, setGated] = useState(false);
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);
  const [kind, setKind] = useState<"INCOME" | "EXPENSE">("INCOME");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("PIX");
  const [description, setDescription] = useState("");
  const [patientId, setPatientId] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      setUpgradeUrl(me.billing.subscriptionUrl);
      const [overview, people] = await Promise.all([
        fetchFinanceOverview("MONTH"),
        fetchPatients().catch(() => [] as PatientSummary[]),
      ]);
      setData(overview);
      setPatients(people);
      setPatientId((current) => current || people[0]?.id || "");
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
      setError(e instanceof Error ? e.message : "Não foi possível abrir o caixa.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    const amountCents = parseReais(amount);
    if (!amountCents || !data) return;
    if (kind === "INCOME" && !patientId) {
      setError("Escolha o paciente da entrada.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createFinanceTransaction({
        kind,
        amountCents,
        method,
        description: description.trim() || undefined,
        patientId: kind === "INCOME" ? patientId : undefined,
      });
      setAmount("");
      setDescription("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível lançar.");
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

  if (gated) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Consultório financeiro</Text>
        <Text style={styles.muted}>
          Disponível no plano Premium. A assinatura é concluída no site.
        </Text>
        {upgradeUrl ? (
          <Pressable style={styles.primary} onPress={() => void Linking.openURL(upgradeUrl)}>
            <Text style={styles.primaryText}>Ver planos no site</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const admin = data?.access.role === "ADMIN";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{data?.report?.label ?? data?.periodLabel ?? "Este mês"}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {data?.report ? (
        <View style={styles.row}>
          <View style={styles.card}>
            <Text style={styles.muted}>Bruto</Text>
            <Text style={styles.money}>{brl(data.report.totals.grossIncomeCents)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.muted}>Líquido</Text>
            <Text style={styles.money}>{brl(data.report.totals.netCents)}</Text>
          </View>
        </View>
      ) : null}
      {admin && data?.report ? (
        <Text style={styles.muted}>Despesas {brl(data.report.totals.totalExpenseCents)}</Text>
      ) : (
        <Text style={styles.muted}>Seu perfil registra entradas. O relatório completo é do administrador.</Text>
      )}

      <Pressable
        style={styles.secondary}
        onPress={() => router.push("/(app)/finances/catalog" as Href)}
      >
        <Text style={styles.secondaryText}>Catálogo de serviços</Text>
      </Pressable>
      <Pressable
        style={styles.secondary}
        onPress={() => router.push("/(app)/finances/purchases" as Href)}
      >
        <Text style={styles.secondaryText}>Pacotes e sessões</Text>
      </Pressable>
      {admin ? (
        <Pressable
          style={styles.secondary}
          onPress={() => router.push("/(app)/finances/recurring" as Href)}
        >
          <Text style={styles.secondaryText}>Despesas fixas</Text>
        </Pressable>
      ) : null}
      {admin ? (
        <Pressable
          style={styles.secondary}
          onPress={() => router.push("/(app)/finances/fiscal-export" as Href)}
        >
          <Text style={styles.secondaryText}>Exportação fiscal</Text>
        </Pressable>
      ) : null}

      <FinanceAgentPanel isAdmin={admin} onConfirmed={() => void load()} />

      <Text style={styles.section}>Novo lançamento</Text>
      <View style={styles.row}>
        <Pressable style={kind === "INCOME" ? styles.chipOn : styles.chip} onPress={() => setKind("INCOME")}>
          <Text style={kind === "INCOME" ? styles.chipTextOn : styles.chipText}>Entrada</Text>
        </Pressable>
        {admin ? (
          <Pressable style={kind === "EXPENSE" ? styles.chipOn : styles.chip} onPress={() => setKind("EXPENSE")}>
            <Text style={kind === "EXPENSE" ? styles.chipTextOn : styles.chipText}>Despesa</Text>
          </Pressable>
        ) : null}
      </View>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="Valor em reais"
        placeholderTextColor={theme.mutedForeground}
      />
      <TextInput
        style={styles.input}
        value={description}
        onChangeText={setDescription}
        placeholder="Descrição"
        placeholderTextColor={theme.mutedForeground}
      />
      <View style={styles.row}>
        {METHODS.map((item) => (
          <Pressable key={item} style={method === item ? styles.chipOn : styles.chip} onPress={() => setMethod(item)}>
            <Text style={method === item ? styles.chipTextOn : styles.chipText}>{item === "CASH" ? "Dinheiro" : item === "CARD" ? "Cartão" : item === "TRANSFER" ? "Transf." : "PIX"}</Text>
          </Pressable>
        ))}
      </View>
      {kind === "INCOME" ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {patients.map((patient) => (
            <Pressable
              key={patient.id}
              style={patientId === patient.id ? styles.chipOn : styles.chip}
              onPress={() => setPatientId(patient.id)}
            >
              <Text style={patientId === patient.id ? styles.chipTextOn : styles.chipText}>{patient.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <Pressable style={styles.primary} disabled={busy} onPress={() => void submit()}>
        <Text style={styles.primaryText}>{busy ? "Salvando…" : "Lançar"}</Text>
      </Pressable>

      <Text style={styles.section}>Lançamentos</Text>
      {data?.transactions.length === 0 ? <Text style={styles.muted}>Nenhum lançamento neste período.</Text> : null}
      {data?.transactions.map((tx) => (
        <View key={tx.id} style={styles.card}>
          <View style={styles.txRow}>
            <View style={styles.txIcon}>
              <Ionicons
                name={tx.kind === "INCOME" ? "arrow-down-circle-outline" : "arrow-up-circle-outline"}
                size={20}
                color={tx.kind === "INCOME" ? theme.success : theme.destructive}
              />
            </View>
            <View style={styles.txText}>
              <Text style={styles.txTitle} numberOfLines={1}>
                {tx.patientName || tx.description || tx.method}
              </Text>
              <Text style={styles.muted}>
                {new Date(tx.occurredAt).toLocaleDateString("pt-BR")} · {tx.method}
              </Text>
            </View>
            <Text style={[styles.txAmount, { color: tx.kind === "INCOME" ? theme.success : theme.destructive }]}>
              {tx.kind === "INCOME" ? "+" : "−"} {brl(tx.amountCents)}
            </Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 10, paddingBottom: 40 },
    center: { flex: 1, alignItems: "center" as const, justifyContent: "center" as const, padding: 24, gap: 12, backgroundColor: t.background },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    section: { marginTop: 8, fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    txRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 10 },
    txIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.background,
    },
    txText: { flex: 1, gap: 2 },
    txTitle: { color: t.foreground, fontWeight: "600" as const, fontSize: 14 },
    txAmount: { fontSize: 15, fontWeight: "800" as const },
    muted: { color: t.mutedForeground, fontSize: 13 },
    error: { color: t.destructive },
    money: { color: t.foreground, fontSize: 18, fontWeight: "800" as const },
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    card: {
      flexGrow: 1,
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: t.border,
      gap: 4,
    },
    cardTitle: { color: t.foreground, fontWeight: "700" as const, fontSize: 16 },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      fontSize: 16,
    },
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
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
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
      paddingHorizontal: 12,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const },
  };
}
