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
  fetchRecurringExpenses,
  saveRecurringExpense,
  setRecurringExpenseActive,
  type RecurringExpenseRow,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const FREQ: Array<{ value: "WEEKLY" | "MONTHLY" | "YEARLY"; label: string }> = [
  { value: "WEEKLY", label: "Semanal" },
  { value: "MONTHLY", label: "Mensal" },
  { value: "YEARLY", label: "Anual" },
];

export default function RecurringScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [rows, setRows] = useState<RecurringExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [frequency, setFrequency] = useState<"WEEKLY" | "MONTHLY" | "YEARLY">("MONTHLY");
  const [anchorDay, setAnchorDay] = useState("1");

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      setRows(await fetchRecurringExpenses());
      setForbidden(false);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (e instanceof ApiClientError && (e.code === "FORBIDDEN" || e.code === "PLAN_REQUIRED")) {
        setForbidden(true);
        setError(e.message);
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar despesas fixas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    if (name.trim().length < 2) {
      Alert.alert("Despesa fixa", "Informe o nome.");
      return;
    }
    const normalized = amount.trim().replace(/\./g, "").replace(",", ".");
    const reais = Number(normalized);
    if (!Number.isFinite(reais) || reais <= 0) {
      Alert.alert("Despesa fixa", "Informe um valor válido.");
      return;
    }
    const day = Number(anchorDay);
    setBusy(true);
    try {
      await saveRecurringExpense({
        name: name.trim(),
        amountCents: Math.round(reais * 100),
        category: category.trim() || undefined,
        frequency,
        anchorDay: Number.isFinite(day) ? day : 1,
        method: "PIX",
      });
      setName("");
      setAmount("");
      setCategory("");
      Alert.alert("Despesa fixa", "Salva.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(row: RecurringExpenseRow) {
    try {
      await setRecurringExpenseActive(row.id, !row.active);
      await load();
    } catch (e) {
      Alert.alert("Despesa fixa", e instanceof Error ? e.message : "Falha ao atualizar.");
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (forbidden) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Apenas administradores."}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Despesas fixas</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.section}>Nova</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Nome (ex.: Aluguel)"
        placeholderTextColor={theme.mutedForeground}
      />
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="Valor (R$)"
        placeholderTextColor={theme.mutedForeground}
      />
      <TextInput
        style={styles.input}
        value={category}
        onChangeText={setCategory}
        placeholder="Categoria (opcional)"
        placeholderTextColor={theme.mutedForeground}
      />
      <View style={styles.row}>
        {FREQ.map((f) => (
          <Pressable
            key={f.value}
            style={frequency === f.value ? styles.chipOn : styles.chip}
            onPress={() => setFrequency(f.value)}
          >
            <Text style={frequency === f.value ? styles.chipTextOn : styles.chipText}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={styles.input}
        value={anchorDay}
        onChangeText={setAnchorDay}
        keyboardType="number-pad"
        placeholder="Dia âncora (1–31)"
        placeholderTextColor={theme.mutedForeground}
      />
      <Pressable style={styles.primary} disabled={busy} onPress={() => void create()}>
        <Text style={styles.primaryText}>{busy ? "Salvando…" : "Guardar despesa fixa"}</Text>
      </Pressable>

      <Text style={styles.section}>Cadastradas</Text>
      {rows.length === 0 ? (
        <Text style={styles.muted}>Nenhuma despesa fixa.</Text>
      ) : (
        rows.map((row) => (
          <View key={row.id} style={styles.card}>
            <Text style={styles.cardTitle}>
              {row.name} · {brl(row.amountCents)}
            </Text>
            <Text style={styles.muted}>
              {row.frequency} · dia {row.anchorDay}
              {row.category ? ` · ${row.category}` : ""} · {row.active ? "ativa" : "inativa"}
            </Text>
            <Pressable style={styles.link} onPress={() => void toggleActive(row)}>
              <Text style={styles.linkText}>{row.active ? "Desativar" : "Reativar"}</Text>
            </Pressable>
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
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const, padding: 24 },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    section: { marginTop: 16, fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    muted: { color: t.mutedForeground, fontSize: 13 },
    error: { color: t.destructive, textAlign: "center" as const },
    row: { flexDirection: "row" as const, gap: 8, flexWrap: "wrap" as const },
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
    link: { marginTop: 6 },
    linkText: { color: t.primary, fontWeight: "700" as const },
  };
}
