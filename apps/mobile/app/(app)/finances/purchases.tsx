import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  ApiClientError,
  createFinancePurchase,
  fetchFinanceServices,
  fetchPatientPurchases,
  fetchPatients,
  type FinanceService,
  type PatientPurchaseRow,
  type PatientSummary,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function PurchasesScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [services, setServices] = useState<FinanceService[]>([]);
  const [patientId, setPatientId] = useState("");
  const [rows, setRows] = useState<PatientPurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState("");
  const [type, setType] = useState<"SINGLE" | "PACKAGE">("PACKAGE");
  const [price, setPrice] = useState("");
  const [sessions, setSessions] = useState("8");
  const [registerPayment, setRegisterPayment] = useState(true);

  const loadPatients = useCallback(async () => {
    const [people, catalog] = await Promise.all([
      fetchPatients(),
      fetchFinanceServices().catch(() => ({ services: [] as FinanceService[] })),
    ]);
    setPatients(people);
    setServices(catalog.services.filter((s) => s.active));
    setPatientId((cur) => cur || people[0]?.id || "");
    setServiceId((cur) => cur || catalog.services.find((s) => s.active)?.id || "");
  }, []);

  const loadPurchases = useCallback(async (pid: string) => {
    if (!pid) {
      setRows([]);
      return;
    }
    setRows(await fetchPatientPurchases(pid));
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          router.replace("/login");
          return;
        }
        await loadPatients();
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 401) {
          router.replace("/login");
          return;
        }
        setError(e instanceof Error ? e.message : "Erro ao carregar.");
      } finally {
        setLoading(false);
      }
    })();
  }, [loadPatients]);

  useEffect(() => {
    if (!patientId) return;
    void loadPurchases(patientId).catch((e) =>
      setError(e instanceof Error ? e.message : "Erro ao listar pacotes."),
    );
  }, [patientId, loadPurchases]);

  async function createSale() {
    if (!patientId || !serviceId) {
      Alert.alert("Venda", "Escolha paciente e serviço.");
      return;
    }
    const normalized = price.trim().replace(/\./g, "").replace(",", ".");
    const reais = Number(normalized);
    if (!Number.isFinite(reais) || reais < 0) {
      Alert.alert("Venda", "Informe um valor válido.");
      return;
    }
    const sessionCount = Number(sessions);
    if (type === "PACKAGE" && (!Number.isFinite(sessionCount) || sessionCount < 2)) {
      Alert.alert("Venda", "Pacote precisa de pelo menos 2 sessões.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createFinancePurchase({
        patientId,
        professionalServiceId: serviceId,
        type,
        agreedPriceCents: Math.round(reais * 100),
        sessionCountTotal: type === "PACKAGE" ? sessionCount : 1,
        registerIncomePayment: registerPayment,
        paymentMethod: "PIX",
      });
      Alert.alert("Venda", "Pacote/sessão registrado.");
      setPrice("");
      await loadPurchases(patientId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao registrar venda.");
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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Pacotes e sessões</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Paciente</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {patients.map((p) => (
          <Pressable
            key={p.id}
            style={patientId === p.id ? styles.chipOn : styles.chip}
            onPress={() => setPatientId(p.id)}
          >
            <Text style={patientId === p.id ? styles.chipTextOn : styles.chipText}>{p.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.section}>Nova venda</Text>
      <Text style={styles.label}>Serviço do catálogo</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {services.map((s) => (
          <Pressable
            key={s.id}
            style={serviceId === s.id ? styles.chipOn : styles.chip}
            onPress={() => {
              setServiceId(s.id);
              if (!price) setPrice((s.defaultPriceCents / 100).toFixed(2).replace(".", ","));
            }}
          >
            <Text style={serviceId === s.id ? styles.chipTextOn : styles.chipText}>
              {s.name} · {brl(s.defaultPriceCents)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.row}>
        <Pressable style={type === "SINGLE" ? styles.chipOn : styles.chip} onPress={() => setType("SINGLE")}>
          <Text style={type === "SINGLE" ? styles.chipTextOn : styles.chipText}>Avulsa</Text>
        </Pressable>
        <Pressable style={type === "PACKAGE" ? styles.chipOn : styles.chip} onPress={() => setType("PACKAGE")}>
          <Text style={type === "PACKAGE" ? styles.chipTextOn : styles.chipText}>Pacote</Text>
        </Pressable>
      </View>
      <TextInput
        style={styles.input}
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        placeholder="Valor total (R$)"
        placeholderTextColor={theme.mutedForeground}
      />
      {type === "PACKAGE" ? (
        <TextInput
          style={styles.input}
          value={sessions}
          onChangeText={setSessions}
          keyboardType="number-pad"
          placeholder="Nº de sessões"
          placeholderTextColor={theme.mutedForeground}
        />
      ) : null}
      <Pressable style={styles.toggle} onPress={() => setRegisterPayment((v) => !v)}>
        <Text style={styles.toggleText}>
          {registerPayment ? "☑ Registrar entrada no caixa" : "☐ Só cadastrar plano (sem entrada)"}
        </Text>
      </Pressable>
      <Pressable style={styles.primary} disabled={busy} onPress={() => void createSale()}>
        <Text style={styles.primaryText}>{busy ? "Salvando…" : "Registrar venda"}</Text>
      </Pressable>

      <Text style={styles.section}>Planos do paciente</Text>
      {rows.length === 0 ? (
        <Text style={styles.muted}>Nenhum pacote/sessão para este paciente.</Text>
      ) : (
        rows.map((row) => (
          <View key={row.purchase.id} style={styles.card}>
            <Text style={styles.cardTitle}>
              {row.purchase.serviceName} · {row.purchase.type === "PACKAGE" ? "Pacote" : "Avulsa"}
            </Text>
            <Text style={styles.muted}>
              {brl(row.purchase.agreedPriceCents)} · {row.consumedCount}/
              {row.purchase.sessionCountTotal} consumidas · {row.pendingCount} pendentes
              {row.hasIncomePayment ? " · pago" : " · sem entrada"}
            </Text>
            {row.sessions.slice(0, 6).map((s) => (
              <Text key={s.id} style={styles.session}>
                #{s.sequence} {s.status === "CONSUMED" ? "✓" : "○"} {brl(s.allocatedPriceCents)}
              </Text>
            ))}
            {row.sessions.length > 6 ? (
              <Text style={styles.muted}>+{row.sessions.length - 6} sessões…</Text>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 8, paddingBottom: 40 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    section: { marginTop: 16, fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    label: { fontSize: 12, color: t.mutedForeground, marginTop: 8 },
    muted: { color: t.mutedForeground, fontSize: 13 },
    error: { color: t.destructive },
    row: { flexDirection: "row" as const, gap: 8, flexWrap: "wrap" as const, paddingVertical: 4 },
    chip: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 999,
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
    chipText: { color: t.foreground, fontWeight: "700" as const, fontSize: 13 },
    chipTextOn: { color: t.primaryForeground, fontWeight: "700" as const, fontSize: 13 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      color: t.foreground,
      backgroundColor: t.card,
      marginTop: 6,
    },
    toggle: { marginTop: 8, paddingVertical: 8 },
    toggleText: { color: t.foreground, fontWeight: "600" as const },
    primary: {
      marginTop: 10,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    card: {
      marginTop: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 4,
    },
    cardTitle: { fontWeight: "700" as const, color: t.foreground },
    session: { fontSize: 12, color: t.mutedForeground },
  };
}
