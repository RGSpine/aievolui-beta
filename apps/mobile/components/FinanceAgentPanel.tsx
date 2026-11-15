import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from "react-native";
import { Audio, InterruptionModeIOS } from "expo-av";
import * as DocumentPicker from "expo-document-picker";
import {
  ApiClientError,
  askFinanceAgent,
  createFinancePurchase,
  createFinanceTransaction,
  saveRecurringExpense,
  type FinanceAgentResult,
} from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  isAdmin: boolean;
  onConfirmed: () => void;
};

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const INTENT_LABEL: Record<FinanceAgentResult["proposal"]["model"]["intent"], string> = {
  register_income: "Entrada",
  register_patient_sale: "Venda",
  register_expense: "Despesa",
  define_fixed_expense: "Gasto fixo",
  report: "Relatório",
  unclear: "Falta um detalhe",
};

export function FinanceAgentPanel({ isAdmin, onConfirmed }: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState<FinanceAgentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);

  async function send(formData: FormData) {
    setBusy(true);
    setError(null);
    try {
      setResult(await askFinanceAgent(formData));
      setText("");
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Não foi possível consultar o agente.");
    } finally {
      setBusy(false);
    }
  }

  async function sendText() {
    const value = text.trim();
    if (!value) return;
    const fd = new FormData();
    fd.append("text", value);
    await send(fd);
  }

  async function sendFile() {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const file = picked.assets[0];
    const fd = new FormData();
    if (text.trim()) fd.append("text", text.trim());
    fd.append("imageFiles", {
      uri: file.uri,
      name: file.name ?? "comprovante",
      type: file.mimeType ?? "image/jpeg",
    } as unknown as Blob);
    await send(fd);
  }

  async function toggleRecord() {
    if (recording) {
      const rec = recordingRef.current;
      recordingRef.current = null;
      setRecording(false);
      if (!rec) return;
      await rec.stopAndUnloadAsync().catch(() => undefined);
      const uri = rec.getURI();
      if (!uri) return;
      const fd = new FormData();
      if (text.trim()) fd.append("text", text.trim());
      fd.append("audio", { uri, name: "caixa.m4a", type: "audio/mp4" } as unknown as Blob);
      await send(fd);
      return;
    }
    const perm = await Audio.requestPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert("Microfone", "Permissão negada.");
      return;
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
      shouldDuckAndroid: true,
    });
    const rec = new Audio.Recording();
    await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    await rec.startAsync();
    recordingRef.current = rec;
    setRecording(true);
  }

  async function confirm() {
    if (!result) return;
    const proposal = result.proposal;
    const cents = proposal.suggestedAmountCents;
    const method = proposal.model.method ?? "PIX";
    const intent = proposal.model.intent;
    if ((intent === "register_expense" || intent === "define_fixed_expense") && !isAdmin) {
      setError("Só o administrador confirma despesa ou gasto fixo.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (intent === "register_income" || intent === "register_expense") {
        if (!cents) throw new Error("O agente não encontrou o valor.");
        if (intent === "register_income" && !proposal.resolvedPatientId) {
          throw new Error("Não reconheci o paciente. Lance a entrada escolhendo o nome abaixo.");
        }
        await createFinanceTransaction({
          kind: intent === "register_income" ? "INCOME" : "EXPENSE",
          amountCents: cents,
          method,
          description: proposal.model.description ?? undefined,
          patientId: proposal.resolvedPatientId ?? undefined,
          category: proposal.model.category ?? undefined,
          source: "AGENT",
          occurredAt: proposal.suggestedOccurredYyyyMmDd
            ? `${proposal.suggestedOccurredYyyyMmDd}T12:00:00-03:00`
            : undefined,
        });
      } else if (intent === "register_patient_sale") {
        if (!cents || !proposal.resolvedPatientId || !proposal.resolvedServiceId) {
          throw new Error("Faltou paciente, serviço do catálogo ou valor para confirmar a venda.");
        }
        const type = proposal.model.purchaseType === "PACKAGE" ? "PACKAGE" : "SINGLE";
        await createFinancePurchase({
          patientId: proposal.resolvedPatientId,
          professionalServiceId: proposal.resolvedServiceId,
          type,
          agreedPriceCents: cents,
          sessionCountTotal: type === "PACKAGE" ? proposal.model.packageSessions ?? 2 : 1,
          registerIncomePayment: proposal.model.registerIncomePaymentGuess !== false,
          paymentMethod: method,
          paymentDescription: proposal.model.description ?? undefined,
        });
      } else if (intent === "define_fixed_expense") {
        if (!cents) throw new Error("O agente não encontrou o valor do gasto fixo.");
        await saveRecurringExpense({
          name: proposal.model.description?.trim() || proposal.model.category?.trim() || "Gasto fixo",
          amountCents: cents,
          category: proposal.model.category ?? undefined,
          method,
          frequency: proposal.model.recurringFrequency ?? "MONTHLY",
          anchorDay: proposal.model.recurringAnchorDay ?? undefined,
        });
      } else {
        return;
      }
      setResult(null);
      onConfirmed();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível confirmar.");
    } finally {
      setBusy(false);
    }
  }

  const intent = result?.proposal.model.intent;
  const canConfirm =
    intent === "register_income" ||
    intent === "register_expense" ||
    intent === "register_patient_sale" ||
    intent === "define_fixed_expense";

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Agente do caixa</Text>
      <Text style={styles.hint}>
        Fale ou escreva. Nada é gravado até você confirmar. A conta do dinheiro fica no sistema, não na IA.
      </Text>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="Ex.: Pix de 180 da Ana hoje"
        placeholderTextColor={theme.mutedForeground}
      />
      <View style={styles.row}>
        <Pressable style={styles.secondary} disabled={busy} onPress={() => void toggleRecord()}>
          <Text style={styles.secondaryText}>{recording ? "Enviar áudio" : "Áudio"}</Text>
        </Pressable>
        <Pressable style={styles.secondary} disabled={busy || recording} onPress={() => void sendFile()}>
          <Text style={styles.secondaryText}>Foto</Text>
        </Pressable>
        <Pressable style={styles.primary} disabled={busy || !text.trim()} onPress={() => void sendText()}>
          {busy ? <ActivityIndicator color={theme.primaryForeground} /> : <Text style={styles.primaryText}>Interpretar</Text>}
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {result ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{INTENT_LABEL[result.proposal.model.intent]}</Text>
          <Text style={styles.body}>{result.proposal.model.assistantMessage}</Text>
          {result.proposal.suggestedAmountCents ? (
            <Text style={styles.body}>{brl(result.proposal.suggestedAmountCents)}</Text>
          ) : null}
          {result.report ? (
            <Text style={styles.body}>
              {result.report.label}: bruto {brl(result.report.totals.grossIncomeCents)}, líquido{" "}
              {brl(result.report.totals.netCents)}
            </Text>
          ) : null}
          {result.proposal.warnings.map((warning) => (
            <Text key={warning} style={styles.warn}>{warning}</Text>
          ))}
          {canConfirm ? (
            <Pressable style={styles.primary} disabled={busy} onPress={() => void confirm()}>
              <Text style={styles.primaryText}>Confirmar lançamento</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    box: { gap: 8, marginBottom: 8 },
    title: { fontSize: 16, fontWeight: "800" as const, color: t.foreground },
    hint: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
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
    row: { flexDirection: "row" as const, gap: 8 },
    primary: {
      flex: 1,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: 10,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    secondary: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const },
    error: { color: t.destructive, fontSize: 13 },
    warn: { color: t.warning, fontSize: 13 },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 12,
      gap: 6,
      borderWidth: 1,
      borderColor: t.border,
    },
    cardTitle: { color: t.foreground, fontWeight: "800" as const },
    body: { color: t.foreground, fontSize: 14, lineHeight: 20 },
  };
}
