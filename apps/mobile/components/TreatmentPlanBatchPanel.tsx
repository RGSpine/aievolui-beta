import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  ApiClientError,
  fetchTreatmentBatchCandidates,
  generateTreatmentBatch,
  type TreatmentBatchCandidate,
} from "@/lib/api-client";
import { formatBrlFromCents } from "@/lib/agenda-finance-projection";
import { toIsoDateLocal } from "@/lib/agenda-week";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  onGenerated: () => void;
};

export function TreatmentPlanBatchPanel({ onGenerated }: Props) {
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<TreatmentBatchCandidate[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [dateIso, setDateIso] = useState(toIsoDateLocal(new Date()));
  const [time, setTime] = useState("09:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [intervalDays, setIntervalDays] = useState("7");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchTreatmentBatchCandidates();
      setCandidates(rows);
      setSelectedId((prev) =>
        rows.some((r) => r.purchaseId === prev) ? prev : (rows[0]?.purchaseId ?? ""),
      );
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
        setCandidates([]);
        return;
      }
      Alert.alert("Lote", e instanceof Error ? e.message : "Não foi possível carregar pacotes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const selected = candidates.find((c) => c.purchaseId === selectedId) ?? null;

  async function handleGenerate() {
    if (!selected) {
      Alert.alert("Lote", "Selecione um pacote do financeiro.");
      return;
    }
    const minutes = Number(durationMinutes);
    const interval = Number(intervalDays);
    if (!Number.isFinite(minutes) || minutes < 15) {
      Alert.alert("Lote", "Duração inválida (mín. 15 min).");
      return;
    }
    if (!Number.isFinite(interval) || interval < 1) {
      Alert.alert("Lote", "Intervalo inválido.");
      return;
    }
    const [hh, mm] = time.split(":").map((p) => Number(p));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) {
      Alert.alert("Lote", "Horário inválido (HH:MM).");
      return;
    }
    const start = new Date(`${dateIso}T00:00:00`);
    if (Number.isNaN(start.getTime())) {
      Alert.alert("Lote", "Data inválida (AAAA-MM-DD).");
      return;
    }
    start.setHours(hh!, mm!, 0, 0);

    setBusy(true);
    try {
      const result = await generateTreatmentBatch({
        purchaseId: selected.purchaseId,
        firstStartAt: start.toISOString(),
        durationMinutes: minutes,
        intervalDays: interval,
        timezoneAtBooking: "America/Sao_Paulo",
        careSetting: "IN_PERSON_CLINIC",
      });
      Alert.alert(
        "Lote",
        result.createdCount === 1
          ? "1 marcação criada."
          : `${result.createdCount} marcações criadas.`,
      );
      await load();
      onGenerated();
    } catch (e) {
      Alert.alert("Lote", e instanceof Error ? e.message : "Falha ao gerar marcações.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Pressable style={styles.toggle} onPress={() => setOpen((v) => !v)}>
        <Text style={styles.toggleText}>
          {open ? "Ocultar lote tratamento/plano" : "Gerar marcações do tratamento/plano"}
        </Text>
      </Pressable>
      {open ? (
        <View style={styles.box}>
          {loading ? (
            <ActivityIndicator />
          ) : candidates.length === 0 ? (
            <Text style={styles.hint}>
              Nenhum pacote com sessões pendentes sem horário. Cadastre vendas no Caixa.
            </Text>
          ) : (
            <>
              <Text style={styles.label}>Pacote</Text>
              {candidates.map((c) => (
                <Pressable
                  key={c.purchaseId}
                  style={[styles.chip, selectedId === c.purchaseId && styles.chipOn]}
                  onPress={() => setSelectedId(c.purchaseId)}
                >
                  <Text
                    style={[styles.chipText, selectedId === c.purchaseId && styles.chipTextOn]}
                  >
                    {c.patientName} · {c.serviceName} · {c.schedulableCount} sessões ·{" "}
                    {formatBrlFromCents(c.schedulableValueCents)}
                  </Text>
                </Pressable>
              ))}
              <Text style={styles.label}>Primeira data (AAAA-MM-DD)</Text>
              <TextInput style={styles.input} value={dateIso} onChangeText={setDateIso} />
              <Text style={styles.label}>Horário (HH:MM)</Text>
              <TextInput style={styles.input} value={time} onChangeText={setTime} />
              <Text style={styles.label}>Duração (min)</Text>
              <TextInput
                style={styles.input}
                value={durationMinutes}
                onChangeText={setDurationMinutes}
                keyboardType="number-pad"
              />
              <Text style={styles.label}>Intervalo (dias)</Text>
              <TextInput
                style={styles.input}
                value={intervalDays}
                onChangeText={setIntervalDays}
                keyboardType="number-pad"
              />
              <Pressable
                style={styles.primary}
                disabled={busy || !selected}
                onPress={() => void handleGenerate()}
              >
                <Text style={styles.primaryText}>
                  {busy ? "Gerando…" : `Gerar ${selected?.schedulableCount ?? 0} marcações`}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    wrap: { paddingHorizontal: 16, marginBottom: 8 },
    toggle: {
      backgroundColor: `${t.primary}18`,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
      paddingHorizontal: 12,
    },
    toggleText: { color: t.primary, fontWeight: "700" as const, textAlign: "center" as const },
    box: {
      marginTop: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 6,
    },
    hint: { color: t.mutedForeground, fontSize: 13 },
    label: { fontSize: 12, color: t.mutedForeground, marginTop: 6 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      minHeight: 40,
      color: t.foreground,
      backgroundColor: t.background,
    },
    chip: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      padding: 10,
      marginTop: 4,
      backgroundColor: t.background,
    },
    chipOn: { borderColor: t.primary, backgroundColor: `${t.primary}14` },
    chipText: { color: t.foreground, fontSize: 13 },
    chipTextOn: { color: t.foreground, fontWeight: "700" as const, fontSize: 13 },
    primary: {
      marginTop: 10,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
