import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  Text,
  View,
} from "react-native";
import { Audio, InterruptionModeIOS } from "expo-av";
import {
  ApiClientError,
  askAgendaReport,
  type AgendaReportResult,
} from "@/lib/api-client";
import { mimeFromAudioUri } from "@/lib/mime-audio";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const SHORTCUTS: Array<{ label: string; text: string }> = [
  { label: "Quantos amanhã?", text: "quantos pacientes amanhã" },
  { label: "Nomes amanhã", text: "quais os nomes dos pacientes amanhã" },
  { label: "Última semana", text: "quantos atendi na última semana" },
  { label: "Último mês", text: "quantos atendi no último mês" },
];

type Props = {
  planBlocked?: boolean;
  upgradeUrl?: string | null;
};

export function AgendaReportsPanel({ planBlocked, upgradeUrl }: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [rec, setRec] = useState<Audio.Recording | null>(null);

  async function runText(text: string) {
    setBusy(true);
    setAnswer(null);
    try {
      const fd = new FormData();
      fd.append("mode", "text");
      fd.append("text", text);
      const result = await askAgendaReport(fd);
      applyResult(result);
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  function applyResult(result: AgendaReportResult) {
    setAnswer(result.answer);
    if (!result.recognized) {
      Alert.alert("Relatório", result.answer);
    }
  }

  function handleError(e: unknown) {
    if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
      Alert.alert("Premium", e.message, [
        { text: "Fechar", style: "cancel" },
        ...(upgradeUrl
          ? [{ text: "Ver planos", onPress: () => void Linking.openURL(upgradeUrl) }]
          : []),
      ]);
      return;
    }
    Alert.alert("Relatório", e instanceof Error ? e.message : "Falha ao gerar relatório.");
  }

  async function startRecording() {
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
      staysActiveInBackground: false,
    });
    const next = new Audio.Recording();
    await next.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    await next.startAsync();
    setRec(next);
    setRecording(true);
  }

  async function stopAndSubmit() {
    if (!rec) return;
    setRecording(false);
    setBusy(true);
    try {
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      setRec(null);
      if (!uri) throw new Error("Não foi possível obter o áudio.");
      const fd = new FormData();
      fd.append("mode", "audio");
      fd.append("audio", {
        uri,
        name: "relatorio.m4a",
        type: mimeFromAudioUri(uri),
      } as unknown as Blob);
      const result = await askAgendaReport(fd);
      applyResult(result);
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  if (planBlocked) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.hint}>
          Relatórios por voz/texto exigem plano Premium.
        </Text>
        {upgradeUrl ? (
          <Pressable style={styles.link} onPress={() => void Linking.openURL(upgradeUrl)}>
            <Text style={styles.linkText}>Ver planos</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Pressable style={styles.toggle} onPress={() => setOpen((v) => !v)}>
        <Text style={styles.toggleText}>
          {open ? "Ocultar relatórios" : "Relatórios da agenda (voz/texto)"}
        </Text>
      </Pressable>
      {open ? (
        <View style={styles.box}>
          <Text style={styles.hint}>Perguntas rápidas (Premium)</Text>
          <View style={styles.chips}>
            {SHORTCUTS.map((item) => (
              <Pressable
                key={item.label}
                style={styles.chip}
                disabled={busy || recording}
                onPress={() => void runText(item.text)}
              >
                <Text style={styles.chipText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          {recording ? (
            <Pressable style={styles.danger} disabled={busy} onPress={() => void stopAndSubmit()}>
              <Text style={styles.dangerText}>Parar e perguntar</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.primary} disabled={busy} onPress={() => void startRecording()}>
              <Text style={styles.primaryText}>Perguntar por áudio</Text>
            </Pressable>
          )}
          {busy ? <ActivityIndicator color={theme.primary} /> : null}
          {answer ? <Text style={styles.answer}>{answer}</Text> : null}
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
      gap: 8,
    },
    hint: { fontSize: 13, color: t.mutedForeground },
    chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 8,
      backgroundColor: t.background,
    },
    chipText: { color: t.foreground, fontSize: 12, fontWeight: "600" as const },
    primary: {
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    danger: {
      backgroundColor: t.destructive,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    dangerText: { color: t.primaryForeground, fontWeight: "700" as const },
    answer: { color: t.foreground, fontSize: 14, lineHeight: 20, marginTop: 4 },
    link: {
      marginTop: 8,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    linkText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
