import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  View,
} from "react-native";
import { Audio, InterruptionModeIOS } from "expo-av";
import * as DocumentPicker from "expo-document-picker";
import { ApiClientError, submitAgendaIntake } from "@/lib/api-client";
import type { AgendaIntakeResult } from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  onBooked: () => void;
};

function countIntakeChanges(result: AgendaIntakeResult): number {
  const created = result.created?.length ?? 0;
  const rescheduled = result.rescheduled?.length ?? 0;
  const cancelled = result.cancelled?.length ?? 0;
  return created + rescheduled + cancelled;
}

function describeIntakeChanges(result: AgendaIntakeResult): string[] {
  const created = result.created?.length ?? 0;
  const rescheduled = result.rescheduled?.length ?? 0;
  const cancelled = result.cancelled?.length ?? 0;
  const lines: string[] = [];
  if (created > 0) {
    lines.push(`${created} marcação(ões) criada(s).`);
  }
  if (rescheduled > 0) {
    lines.push(`${rescheduled} remarcada(s).`);
  }
  if (cancelled > 0) {
    lines.push(`${cancelled} desmarcada(s).`);
  }
  return lines;
}

export function AgendaIntakePanel({ onBooked }: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [busy, setBusy] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);

  async function submitAudioUri(uri: string) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("mode", "audio");
      fd.append("audio", {
        uri,
        name: "agenda-intake.m4a",
        type: "audio/mp4",
      } as unknown as Blob);

      const result = await submitAgendaIntake(fd);
      const errCount = result.errors.length + result.issues.length;
      Alert.alert(
        "Agenda por áudio",
        [
          result.summary,
          ...describeIntakeChanges(result),
          errCount > 0 ? `${errCount} aviso(s)/erro(s).` : null,
        ]
          .filter(Boolean)
          .join("\n"),
      );
      if (countIntakeChanges(result) > 0) onBooked();
    } catch (e) {
      Alert.alert(
        "Agenda por áudio",
        e instanceof ApiClientError ? e.message : "Erro ao processar áudio.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function startRecording() {
    if (busy || recording) return;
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
    setRecording(rec);
  }

  async function stopRecording() {
    const rec = recording ?? recordingRef.current;
    if (!rec) return;
    recordingRef.current = null;
    setRecording(null);
    try {
      await rec.stopAndUnloadAsync();
    } catch {
      // ignore
    }
    const uri = rec.getURI();
    if (!uri) {
      Alert.alert("Agenda", "Não foi possível obter o áudio.");
      return;
    }
    await submitAudioUri(uri);
  }

  async function pickImage() {
    if (busy) return;
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;

    setBusy(true);
    try {
      const asset = picked.assets[0];
      const fd = new FormData();
      fd.append("mode", "image");
      fd.append("image", {
        uri: asset.uri,
        name: asset.name ?? "agenda-intake.jpg",
        type: asset.mimeType ?? "image/jpeg",
      } as unknown as Blob);

      const result = await submitAgendaIntake(fd);
      Alert.alert(
        "Agenda por foto",
        [result.summary, ...describeIntakeChanges(result)].filter(Boolean).join("\n") ||
          "Processado.",
      );
      if (countIntakeChanges(result) > 0) onBooked();
    } catch (e) {
      Alert.alert(
        "Agenda por foto",
        e instanceof ApiClientError ? e.message : "Erro ao processar imagem.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Agenda por voz ou foto</Text>
      <Text style={styles.help}>
        Ex.: “Agende o João amanhã às 14h”, “Remarque a Ana para sexta às 16h”,
        “Desmarque o Pedro de amanhã”
      </Text>
      <View style={styles.actions}>
        {recording ? (
          <Pressable style={[styles.btn, styles.danger]} onPress={() => void stopRecording()}>
            <Text style={styles.btnText}>Parar e agendar</Text>
          </Pressable>
        ) : (
          <Pressable
            style={[styles.btn, styles.primary]}
            onPress={() => void startRecording()}
            disabled={busy}
          >
            <Text style={styles.btnText}>Gravar áudio</Text>
          </Pressable>
        )}
        <Pressable style={[styles.btn, styles.secondary]} onPress={() => void pickImage()} disabled={busy}>
          <Text style={styles.btnText}>Foto / PDF</Text>
        </Pressable>
      </View>
      {busy ? <ActivityIndicator color={theme.primary} /> : null}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    wrap: {
      backgroundColor: `${t.primary}15`,
      borderRadius: 12,
      padding: 14,
      gap: 8,
      borderWidth: 1,
      borderColor: `${t.primary}40`,
      marginHorizontal: 16,
      marginBottom: 8,
    },
    title: { fontSize: 14, fontWeight: "800" as const, color: t.primary },
    help: { fontSize: 12, color: t.mutedForeground },
    actions: { flexDirection: "row" as const, gap: 8 },
    btn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    primary: { backgroundColor: t.primary },
    secondary: { backgroundColor: t.clinical },
    danger: { backgroundColor: t.destructive },
    btnText: { color: t.primaryForeground, fontWeight: "700" as const, fontSize: 13 },
  };
}
