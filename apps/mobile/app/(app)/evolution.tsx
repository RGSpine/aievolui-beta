import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Audio, InterruptionModeIOS } from "expo-av";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { EvolutionReviewCard } from "@/components/EvolutionReviewCard";
import { PatientPicker, type SelectedPatient } from "@/components/PatientPicker";
import {
  ApiClientError,
  fetchEvolutionJob,
  generateEvolution,
  saveEvolutionReview,
  signUpload,
  type EvolutionAsyncPayload,
} from "@/lib/api-client";
import {
  buildSavePayload,
  parseEvolutionResult,
  type EvolutionReview,
} from "@/lib/evolution-review";
import { getLocalFileSize, putLocalFileToSignedUrl } from "@/lib/local-file-upload";
import { mimeFromAudioUri } from "@/lib/mime-audio";

type UiState = "idle" | "recording" | "uploading" | "processing" | "done";

function secondsFromMillis(ms: number): number {
  return Math.max(0, Math.floor(ms / 1000));
}

export default function EvolutionScreen() {
  const params = useLocalSearchParams<{ linkedPatientId?: string; linkedPatientName?: string }>();
  const [selectedPatient, setSelectedPatient] = useState<SelectedPatient>(() =>
    params.linkedPatientId && params.linkedPatientName
      ? { id: params.linkedPatientId, name: params.linkedPatientName }
      : null,
  );
  const [uiState, setUiState] = useState<UiState>("idle");
  const [durationSec, setDurationSec] = useState(0);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [rawResult, setRawResult] = useState<unknown>(null);
  const [review, setReview] = useState<EvolutionReview | null>(null);
  const [saved, setSaved] = useState<{ isNewPatient: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      void (async () => {
        try {
          const active = recordingRef.current;
          if (active) {
            await active.stopAndUnloadAsync();
          }
        } catch {
          // ignore
        }
      })();
    };
  }, []);

  const canRecord = useMemo(
    () => (uiState === "idle" || uiState === "done") && !saved,
    [uiState, saved],
  );

  function applyGenerationResult(result: unknown) {
    setRawResult(result);
    setReview(parseEvolutionResult(result));
    setSaved(null);
    setUiState("done");
  }

  async function startRecording() {
    if (!canRecord) return;
    setError(null);
    setRawResult(null);
    setReview(null);
    setSaved(null);
    setDurationSec(0);

    const perm = await Audio.requestPermissionsAsync();
    if (perm.status !== "granted") {
      setError("Permissão do microfone negada.");
      return;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
      shouldDuckAndroid: true,
      staysActiveInBackground: false,
    });

    const rec = new Audio.Recording();
    await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    await rec.startAsync();
    recordingRef.current = rec;
    setRecording(rec);
    setUiState("recording");

    const startedAt = Date.now();
    intervalRef.current = setInterval(() => {
      setDurationSec(secondsFromMillis(Date.now() - startedAt));
    }, 250);
  }

  async function stopRecordingAndSubmit() {
    if (!recording) return;
    setUiState("uploading");

    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;

    const rec = recording;
    recordingRef.current = null;
    setRecording(null);

    try {
      await rec.stopAndUnloadAsync();
    } catch {
      // ignore
    }

    const uri = rec.getURI();
    if (!uri) {
      setError("Não foi possível obter o áudio gravado.");
      setUiState("idle");
      return;
    }

    try {
      const sizeBytes = await getLocalFileSize(uri);
      const contentType = mimeFromAudioUri(uri);

      const signed = await signUpload({
        kind: "audio",
        contentType,
        sizeBytes,
      });

      await putLocalFileToSignedUrl({
        uri,
        signedUrl: signed.signedUrl,
        contentType: signed.contentType,
      });

      const fd = new FormData();
      fd.append("audioStoragePath", signed.path);
      fd.append("audioDurationSec", String(Math.max(0, Math.floor(durationSec))));

      setUiState("processing");
      const evolution = await generateEvolution(fd);

      const maybeAsync = evolution as EvolutionAsyncPayload;
      if ("async" in evolution && maybeAsync.async === true) {
        const started = Date.now();
        const maxMs = 2 * 60 * 1000;
        let job = await fetchEvolutionJob(maybeAsync.jobId);
        while (Date.now() - started < maxMs) {
          if (job.status === "SUCCEEDED") {
            applyGenerationResult(job.result);
            return;
          }
          if (job.status === "FAILED") {
            setError(job.error);
            setUiState("done");
            return;
          }
          await new Promise((r) => setTimeout(r, 2000));
          job = await fetchEvolutionJob(maybeAsync.jobId);
        }
        setError("Tempo limite ao aguardar processamento da evolução.");
        setUiState("done");
        return;
      }

      applyGenerationResult(evolution);
    } catch (e) {
      if (e instanceof ApiClientError) {
        setError(`${e.code}: ${e.message}`);
      } else {
        setError(e instanceof Error ? e.message : "Erro ao processar evolução.");
      }
      setUiState("done");
    }
  }

  async function handleSave() {
    if (!review || !rawResult || saved) return;
    setSaving(true);
    setError(null);
    try {
      const payload = buildSavePayload(review, rawResult, selectedPatient?.id);
      const result = await saveEvolutionReview(payload);
      setSaved({ isNewPatient: result.isNewPatient });
    } catch (e) {
      if (e instanceof ApiClientError) {
        setError(`${e.code}: ${e.message}`);
      } else {
        setError(e instanceof Error ? e.message : "Erro ao salvar evolução.");
      }
    } finally {
      setSaving(false);
    }
  }

  function resetUi() {
    setUiState("idle");
    setDurationSec(0);
    setRawResult(null);
    setReview(null);
    setSaved(null);
    setError(null);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Nova Evolução</Text>
          <Text style={styles.subtitle}>Grave e gere uma evolução clínica por áudio.</Text>
        </View>

        <View style={styles.card}>
          <PatientPicker
            value={selectedPatient}
            onChange={setSelectedPatient}
            disabled={uiState === "recording" || uiState === "uploading" || uiState === "processing"}
          />
          <Text style={styles.label}>Status</Text>
          <View style={styles.rowBetween}>
            <Text style={styles.value}>
              {uiState === "idle"
                ? "Pronto"
                : uiState === "recording"
                  ? "Gravando…"
                  : uiState === "uploading"
                    ? "Enviando áudio…"
                    : uiState === "processing"
                      ? "Processando…"
                      : "Finalizado"}
            </Text>
            {uiState === "uploading" || uiState === "processing" || saving ? (
              <ActivityIndicator size="small" color="#2563eb" />
            ) : null}
          </View>

          <Text style={styles.help}>Duração: {durationSec}s</Text>

          <View style={styles.actions}>
            {canRecord ? (
              <Pressable
                style={[styles.circleBtn, styles.primary]}
                onPress={() => void startRecording()}
              >
                <Ionicons name="mic" size={28} color="#fff" />
                <Text style={styles.circleBtnText}>Gravar</Text>
              </Pressable>
            ) : null}

            {uiState === "recording" ? (
              <Pressable
                style={[styles.circleBtn, styles.danger]}
                onPress={() => void stopRecordingAndSubmit()}
              >
                <Ionicons name="square" size={28} color="#fff" />
                <Text style={styles.circleBtnText}>Parar</Text>
              </Pressable>
            ) : null}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>

        {review ? (
          <>
            <EvolutionReviewCard review={review} saved={saved} />
            <View style={styles.footerActions}>
              {!saved ? (
                <Pressable
                  style={[styles.smallBtn, saving && styles.btnDisabled]}
                  onPress={() => void handleSave()}
                  disabled={saving}
                >
                  <Text style={styles.smallBtnText}>
                    {saving ? "Salvando…" : "Salvar evolução"}
                  </Text>
                </Pressable>
              ) : (
                <Pressable style={styles.secondaryBtn} onPress={() => router.push("/patients")}>
                  <Text style={styles.secondaryBtnText}>Ver pacientes</Text>
                </Pressable>
              )}
              <Pressable style={styles.outlineBtn} onPress={resetUi}>
                <Text style={styles.outlineBtnText}>Nova gravação</Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0f172a" },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  header: { gap: 6 },
  title: { fontSize: 24, fontWeight: "800", color: "#f8fafc" },
  subtitle: { color: "#94a3b8" },
  card: { backgroundColor: "#0b1220", borderRadius: 12, padding: 16, gap: 10 },
  label: { color: "#cbd5e1", fontWeight: "700" },
  value: { color: "#f1f5f9", fontWeight: "600" },
  help: { color: "#94a3b8" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  actions: { flexDirection: "row", gap: 12, marginTop: 8 },
  circleBtn: { flex: 1, borderRadius: 999, paddingVertical: 16, alignItems: "center", gap: 6 },
  primary: { backgroundColor: "#2563eb" },
  danger: { backgroundColor: "#ef4444" },
  circleBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  error: { color: "#fca5a5", marginTop: 8 },
  footerActions: { gap: 10 },
  smallBtn: { paddingVertical: 14, borderRadius: 10, backgroundColor: "#16a34a", alignItems: "center" },
  smallBtnText: { color: "#fff", fontWeight: "800" },
  secondaryBtn: { paddingVertical: 14, borderRadius: 10, backgroundColor: "#2563eb", alignItems: "center" },
  secondaryBtnText: { color: "#fff", fontWeight: "800" },
  outlineBtn: {
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#334155",
    alignItems: "center",
  },
  outlineBtnText: { color: "#cbd5e1", fontWeight: "700" },
  btnDisabled: { opacity: 0.6 },
});
