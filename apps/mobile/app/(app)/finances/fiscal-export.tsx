import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  ApiClientError,
  exportReceitaSaudeCsv,
  fetchFiscalExportTransactions,
  type FiscalExportTransaction,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { shareCsvFromBase64 } from "@/lib/share-csv";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function monthBounds(): { start: string; end: string; label: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1, 0, 0, 0));
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59));
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    label: now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
  };
}

export default function FiscalExportScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const bounds = useMemo(() => monthBounds(), []);
  const [rows, setRows] = useState<FiscalExportTransaction[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const list = await fetchFiscalExportTransactions(bounds.start, bounds.end);
      setRows(list.filter((r) => r.kind === "INCOME"));
      setSelected(new Set());
      setForbidden(false);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (
        e instanceof ApiClientError &&
        (e.code === "FORBIDDEN" || e.code === "PLAN_REQUIRED")
      ) {
        setForbidden(true);
        setError(e.message);
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar exportação.");
    } finally {
      setLoading(false);
    }
  }, [bounds.end, bounds.start]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectReady() {
    setSelected(
      new Set(rows.filter((r) => r.fiscal.canExportReceitaSaude).map((r) => r.id)),
    );
  }

  async function exportSelected() {
    if (selected.size === 0) {
      Alert.alert("Exportação", "Selecione ao menos uma receita pronta.");
      return;
    }
    setBusy(true);
    try {
      const result = await exportReceitaSaudeCsv([...selected]);
      await shareCsvFromBase64(result.filename, result.csvBase64);
      if (result.warnings.length) {
        Alert.alert("Exportação", result.warnings.join("\n"));
      }
      await load();
    } catch (e) {
      Alert.alert("Exportação", e instanceof Error ? e.message : "Falha ao exportar.");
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

  if (forbidden) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Apenas administradores."}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Exportação fiscal</Text>
      <Text style={styles.muted}>
        Receita Saúde · {bounds.label}. NFS-e / certificado A1 ficam na web.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.row}>
        <Pressable style={styles.secondary} onPress={selectReady}>
          <Text style={styles.secondaryText}>Selecionar prontas</Text>
        </Pressable>
        <Pressable style={styles.primary} disabled={busy} onPress={() => void exportSelected()}>
          <Text style={styles.primaryText}>
            {busy ? "Exportando…" : `Exportar CSV (${selected.size})`}
          </Text>
        </Pressable>
      </View>

      {rows.length === 0 ? (
        <Text style={styles.muted}>Nenhuma entrada neste mês.</Text>
      ) : (
        rows.map((row) => {
          const on = selected.has(row.id);
          const ready = row.fiscal.canExportReceitaSaude;
          return (
            <Pressable
              key={row.id}
              style={[styles.card, on ? styles.cardOn : null]}
              onPress={() => toggle(row.id)}
              disabled={!ready}
            >
              <Text style={styles.cardTitle}>
                {on ? "☑" : "☐"} {brl(row.amountCents)} · {row.patientName ?? "Sem paciente"}
              </Text>
              <Text style={styles.muted}>
                {new Date(row.occurredAt).toLocaleDateString("pt-BR")} · {row.fiscal.status}
                {ready ? " · pronta" : ` · falta: ${row.fiscal.missingFields.join(", ") || "dados"}`}
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 8, paddingBottom: 40 },
    center: {
      flex: 1,
      justifyContent: "center" as const,
      alignItems: "center" as const,
      padding: 24,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    muted: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    error: { color: t.destructive, textAlign: "center" as const },
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8, marginTop: 8 },
    primary: {
      flexGrow: 1,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: 12,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    secondary: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: 12,
      backgroundColor: t.card,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const },
    card: {
      marginTop: 6,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 4,
      opacity: 1,
    },
    cardOn: { borderColor: t.primary },
    cardTitle: { fontWeight: "700" as const, color: t.foreground },
  };
}
