import { useEffect, useMemo, useRef, useState } from "react";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { Audio, InterruptionModeIOS } from "expo-av";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { ExamAttachmentPicker, type ExamAttachment } from "@/components/ExamAttachmentPicker";
import { AppointmentEvolutionBanner } from "@/components/AppointmentEvolutionBanner";
import { CopyLastEvolutionPanel } from "@/components/CopyLastEvolutionPanel";
import { EvolutionReviewCard } from "@/components/EvolutionReviewCard";
import { PatientPicker, type SelectedPatient } from "@/components/PatientPicker";
import { PlanLimitsBanner } from "@/components/PlanLimitsBanner";
import {
  ApiClientError,
  fetchEvolutionJob,
  fetchMe,
  fetchAppointmentEvolutionBootstrap,
  fetchSimilarPatients,
  generateEvolution,
  generateEvolutionPdf,
  saveEvolutionReview,
  signUpload,
  type EvolutionAsyncPayload,
  type AppointmentEvolutionBootstrap,
  type MeProfile,
} from "@/lib/api-client";
import {
  buildSavePayload,
  mergeCopiedArtifactsIntoPayload,
  mergeCopiedArtifactsIntoRawResult,
  parseEvolutionResult,
  type EvolutionReview,
} from "@/lib/evolution-review";
import { uploadExamAttachments } from "@/lib/exam-upload";
import { getLocalFileSize, putLocalFileToSignedUrl } from "@/lib/local-file-upload";
import { mimeFromAudioUri } from "@/lib/mime-audio";
import { sharePdfFromBase64 } from "@/lib/share-pdf";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type UiState = "idle" | "recording" | "uploading" | "processing" | "done";

const DEFAULT_MAX_AUDIO_SECONDS = 30;

function secondsFromMillis(ms: number): number {
  return Math.max(0, Math.floor(ms / 1000));
}

function maxAudioSecondsFromMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return Number.POSITIVE_INFINITY;
  return Math.max(1, Math.round(minutes * 60));
}

export default function EvolutionScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{
    linkedPatientId?: string;
    linkedPatientName?: string;
    appointmentId?: string;
    copyLast?: string;
  }>();
  const appointmentIdParam =
    typeof params.appointmentId === "string" ? params.appointmentId : undefined;
  const autoCopyLast = params.copyLast === "1";
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [appointmentBootstrap, setAppointmentBootstrap] =
    useState<AppointmentEvolutionBootstrap | null>(null);
  const [mergeBaseContent, setMergeBaseContent] = useState<string | null>(null);
  const copiedArtifactsRef = useRef<{
    professionalActions?: { v: 1; items: unknown[] };
    patientHandout?: { v: 1; bullets: string[]; summary?: string };
    medicationsAndSupplements?: {
      v: 1;
      items: unknown[];
      summary?: string;
    };
    clinicalMeta?: Record<string, string | undefined>;
  } | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<SelectedPatient>(() =>
    params.linkedPatientId && params.linkedPatientName
      ? { id: params.linkedPatientId, name: params.linkedPatientName }
      : null,
  );
  const [examAttachments, setExamAttachments] = useState<ExamAttachment[]>([]);
  const [revisionMode, setRevisionMode] = useState(false);
  const [revisionText, setRevisionText] = useState("");
  const [uiState, setUiState] = useState<UiState>("idle");
  const [durationSec, setDurationSec] = useState(0);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [rawResult, setRawResult] = useState<unknown>(null);
  const [review, setReview] = useState<EvolutionReview | null>(null);
  const [saved, setSaved] = useState<{ isNewPatient: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const maxAudioSecondsRef = useRef(DEFAULT_MAX_AUDIO_SECONDS);

  useEffect(() => {
    void fetchMe()
      .then(async (me) => {
        setProfile(me);
        maxAudioSecondsRef.current = maxAudioSecondsFromMinutes(me.plan.limits.maxAudioMinutes);
        const profiles = me.team?.profiles ?? [];
        if (profiles.length === 1) {
          const { setIntraUserSession } = await import("@/lib/intra-user-session");
          await setIntraUserSession({ id: profiles[0]!.id });
        }
      })
      .catch(() => {
        // banner opcional — fluxo de gravação continua com default FREE
      });
  }, []);

  useEffect(() => {
    if (!appointmentIdParam) return;
    void fetchAppointmentEvolutionBootstrap(appointmentIdParam)
      .then((bootstrap) => {
        setAppointmentBootstrap(bootstrap);
        setSelectedPatient({ id: bootstrap.patientId, name: bootstrap.patientName });
        if (!bootstrap.canStartEvolution && bootstrap.blockReason) {
          setError(bootstrap.blockReason);
        }
      })
      .catch((e) => {
        setError(
          e instanceof ApiClientError ? e.message : "Erro ao carregar consulta da agenda.",
        );
      });
  }, [appointmentIdParam]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      void (async () => {
        try {
          const active = recordingRef.current;
          if (active) await active.stopAndUnloadAsync();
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

  const busy = uiState === "recording" || uiState === "uploading" || uiState === "processing";

  function applyGenerationResult(result: unknown) {
    const merged = mergeCopiedArtifactsIntoRawResult(result, copiedArtifactsRef.current);
    const nextReview = parseEvolutionResult(merged);
    setRawResult(merged);
    setReview(nextReview);
    setSaved(null);
    setUiState("done");
    if (nextReview?.nome) {
      void maybeWarnSimilarPatients(nextReview.nome);
    }
  }

  async function maybeWarnSimilarPatients(detectedName: string) {
    if (selectedPatient?.id) return;
    const name = detectedName.trim();
    if (name.length < 2) return;
    try {
      const hits = await fetchSimilarPatients(name);
      if (hits.length === 0) return;
      const top = hits.slice(0, 3);
      Alert.alert(
        "Pacientes parecidos",
        `Encontramos nomes similares a “${name}”. Deseja vincular a um existente?`,
        [
          { text: "Manter novo", style: "cancel" },
          ...top.map((hit) => ({
            text: hit.name,
            onPress: () => setSelectedPatient({ id: hit.id, name: hit.name }),
          })),
        ],
      );
    } catch {
      // detecção opcional — não bloqueia o fluxo
    }
  }

  function handleApiError(e: unknown) {
    if (e instanceof ApiClientError) {
      setError(`${e.code}: ${e.message}`);
      if (e.code === "PLAN_LIMIT" && profile?.billing.subscriptionUrl) {
        Alert.alert(
          "Limite do plano",
          e.message,
          [
            { text: "Fechar", style: "cancel" },
            {
              text: "Ver planos",
              onPress: () => void Linking.openURL(profile.billing.subscriptionUrl),
            },
          ],
        );
      }
    } else {
      setError(e instanceof Error ? e.message : "Erro ao processar evolução.");
    }
  }

  async function pollEvolutionJob(jobId: string) {
    const started = Date.now();
    const maxMs = 2 * 60 * 1000;
    let job = await fetchEvolutionJob(jobId);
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
      job = await fetchEvolutionJob(jobId);
    }
    setError("Tempo limite ao aguardar processamento da evolução.");
    setUiState("done");
  }

  async function submitEvolutionFormData(buildForm: () => Promise<FormData> | FormData) {
    setError(null);
    setUiState("uploading");
    try {
      const fd = await buildForm();
      setUiState("processing");
      const evolution = await generateEvolution(fd);
      const maybeAsync = evolution as EvolutionAsyncPayload;
      if ("async" in evolution && maybeAsync.async === true) {
        await pollEvolutionJob(maybeAsync.jobId);
        return;
      }
      applyGenerationResult(evolution);
    } catch (e) {
      handleApiError(e);
      setUiState("done");
    }
  }

  async function buildFormWithExams(extra?: { audioStoragePath?: string; audioDurationSec?: number; audioSizeBytes?: number }) {
    const fd = new FormData();
    if (extra?.audioStoragePath) {
      fd.append("audioStoragePath", extra.audioStoragePath);
      fd.append("audioDurationSec", String(extra.audioDurationSec ?? 0));
      if (extra.audioSizeBytes && extra.audioSizeBytes > 0) {
        fd.append("audioSizeBytes", String(extra.audioSizeBytes));
      }
    }
    if (revisionMode && revisionText.trim().length > 0) {
      fd.append("revisionMode", "true");
      fd.append("revisionContent", revisionText.trim());
    }
    if (mergeBaseContent) {
      fd.append("mergeMode", "true");
      fd.append("existingContent", mergeBaseContent);
    }
    if (examAttachments.length > 0) {
      const paths = await uploadExamAttachments(examAttachments);
      fd.append("examStoragePaths", JSON.stringify(paths));
    }
    return fd;
  }

  async function processRevisionText() {
    if (revisionText.trim().length < 20) {
      Alert.alert("Revisão por texto", "Cole ou escreva o texto clínico a revisar (mín. 20 caracteres).");
      return;
    }
    await submitEvolutionFormData(() => buildFormWithExams());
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
      const elapsed = secondsFromMillis(Date.now() - startedAt);
      setDurationSec(elapsed);
      if (elapsed >= maxAudioSecondsRef.current) {
        void stopRecordingAndSubmit(true);
      }
    }, 250);
  }

  async function stopRecordingAndSubmit(forcedByLimit = false) {
    if (!recording) return;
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

    if (forcedByLimit) {
      const limitLabel =
        maxAudioSecondsRef.current < 60
          ? `${maxAudioSecondsRef.current} seg`
          : `${Math.round(maxAudioSecondsRef.current / 60)} min`;
      Alert.alert(
        "Limite de áudio",
        `Seu plano permite até ${limitLabel} de gravação. O áudio será enviado agora.`,
      );
    }

    await submitEvolutionFormData(async () => {
      const sizeBytes = await getLocalFileSize(uri);
      const contentType = mimeFromAudioUri(uri);
      const signed = await signUpload({ kind: "audio", contentType, sizeBytes });
      await putLocalFileToSignedUrl({
        uri,
        signedUrl: signed.signedUrl,
        contentType: signed.contentType,
      });
      return buildFormWithExams({
        audioStoragePath: signed.path,
        audioDurationSec: durationSec,
        audioSizeBytes: sizeBytes,
      });
    });
  }

  async function processExamsOnly() {
    if (examAttachments.length === 0) {
      Alert.alert("Exames", "Anexe pelo menos um exame (imagem ou PDF).");
      return;
    }
    await submitEvolutionFormData(() => buildFormWithExams());
  }

  async function handleSave() {
    if (!review || !rawResult || saved) return;
    setSaving(true);
    setError(null);
    try {
      const payload = buildSavePayload(
        review,
        rawResult,
        selectedPatient?.id,
        appointmentIdParam,
      );
      const copied = copiedArtifactsRef.current;
      if (copied) {
        mergeCopiedArtifactsIntoPayload(payload, copied);
      }
      const result = await saveEvolutionReview(payload);
      setSaved({ isNewPatient: result.isNewPatient });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function handleSharePdf() {
    if (!review) return;
    setSharingPdf(true);
    setError(null);
    try {
      const pdf = await generateEvolutionPdf({
        patientName: review.nome,
        patientAge: review.idade || undefined,
        patientDiagnosis: review.diagnostico || undefined,
        attendanceDate: review.dataAtendimento || undefined,
        queixa: review.queixa,
        diagnostico: review.diagnostico,
        conduta: review.conduta,
        content: review.transcription,
        examsAnalysis: review.examsAnalysis || undefined,
      });
      await sharePdfFromBase64(pdf.fileName, pdf.pdfBase64);
    } catch (e) {
      handleApiError(e);
    } finally {
      setSharingPdf(false);
    }
  }

  function resetUi() {
    setUiState("idle");
    setDurationSec(0);
    setRawResult(null);
    setReview(null);
    setSaved(null);
    setExamAttachments([]);
    setMergeBaseContent(null);
    setRevisionMode(false);
    setRevisionText("");
    copiedArtifactsRef.current = null;
    setError(null);
  }

  const evolutionBlocked =
    appointmentBootstrap != null && !appointmentBootstrap.canStartEvolution;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Nova Evolução</Text>
          <Text style={styles.subtitle}>Grave áudio, anexe exames e gere a evolução clínica.</Text>
          <Pressable onPress={() => router.push("/(app)/recording-tips" as Href)}>
            <Text style={styles.tipsLink}>Dicas de gravação</Text>
          </Pressable>
        </View>

        {profile ? <PlanLimitsBanner profile={profile} /> : null}

        {appointmentBootstrap ? (
          <AppointmentEvolutionBanner
            slotLabel={appointmentBootstrap.slotLabel}
            patientName={appointmentBootstrap.patientName}
          />
        ) : null}

        <View style={styles.card}>
          <PatientPicker
            value={selectedPatient}
            onChange={setSelectedPatient}
            disabled={busy || saving || Boolean(appointmentIdParam)}
          />

          <CopyLastEvolutionPanel
            patientId={selectedPatient?.id ?? null}
            autoApply={autoCopyLast}
            hasExistingText={Boolean(mergeBaseContent?.trim() || review)}
            onApply={(draft) => {
              setMergeBaseContent(draft.content ?? "");
              const actions = draft.professionalActions;
              const handout = draft.patientHandout;
              const meds = draft.medicationsAndSupplements;
              const hasActions =
                Array.isArray(actions?.items) && actions.items.length > 0;
              const hasHandout =
                Boolean(handout?.summary?.trim()) ||
                (Array.isArray(handout?.bullets) && handout.bullets.length > 0);
              const hasMeds =
                Boolean(meds?.summary?.trim()) ||
                (Array.isArray(meds?.items) && meds.items.length > 0);
              const hasClinicalMeta = Boolean(
                draft.clinicalMeta &&
                  Object.values(draft.clinicalMeta).some(
                    (v) => typeof v === "string" && v.trim().length > 0,
                  ),
              );
              const artifacts =
                hasActions || hasHandout || hasMeds || hasClinicalMeta
                  ? {
                      professionalActions: hasActions ? actions : undefined,
                      patientHandout: hasHandout ? handout : undefined,
                      medicationsAndSupplements: hasMeds ? meds : undefined,
                      clinicalMeta: hasClinicalMeta ? draft.clinicalMeta : undefined,
                    }
                  : null;
              copiedArtifactsRef.current = artifacts;

              // Atualiza revisão/salvamento imediatamente (não só na próxima gravação).
              const rawFromCopy = {
                nome: selectedPatient?.name?.trim() || "Paciente",
                idade: "",
                dataAtendimento: "",
                queixa: draft.queixa?.trim() || "",
                diagnostico: draft.diagnostico?.trim() || "",
                conduta: draft.conduta?.trim() || "",
                transcricao_corrigida: draft.content ?? "",
                examsAnalysis: draft.examsAnalysis?.trim() || "",
                professionalActions: artifacts?.professionalActions,
                patientHandout: artifacts?.patientHandout,
                medicationsAndSupplements: artifacts?.medicationsAndSupplements,
                clinicalMeta: artifacts?.clinicalMeta,
              };
              const merged = mergeCopiedArtifactsIntoRawResult(rawFromCopy, artifacts);
              setRawResult(merged);
              setReview(parseEvolutionResult(merged));
              setSaved(null);
              setUiState("done");
            }}
          />

          {mergeBaseContent ? (
            <Text style={styles.mergeHint}>
              Mesclar ativo — grave só o que mudou hoje; a IA integra com a base anterior.
            </Text>
          ) : null}

          <ExamAttachmentPicker
            value={examAttachments}
            onChange={setExamAttachments}
            disabled={busy || saving || Boolean(saved)}
          />

          <Pressable
            style={styles.revisionToggle}
            disabled={busy || saving || Boolean(saved)}
            onPress={() => setRevisionMode((v) => !v)}
          >
            <Text style={styles.revisionToggleText}>
              {revisionMode ? "Ocultar revisão por texto" : "Revisão por texto (sem áudio)"}
            </Text>
          </Pressable>
          {revisionMode ? (
            <View style={styles.revisionBox}>
              <Text style={styles.help}>
                Cole a evolução/rascunho para a IA estruturar (queixa, conduta, action items…).
              </Text>
              <TextInput
                style={styles.revisionInput}
                value={revisionText}
                onChangeText={setRevisionText}
                multiline
                placeholder="Texto clínico a revisar…"
                placeholderTextColor={theme.mutedForeground}
                editable={!busy && !saving && !saved}
              />
              {canRecord && !evolutionBlocked ? (
                <Pressable
                  style={[styles.secondaryBtn, styles.fullWidth]}
                  onPress={() => void processRevisionText()}
                >
                  <Text style={styles.secondaryBtnText}>Revisar texto</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.label}>Status</Text>
          <View style={styles.rowBetween}>
            <Text style={styles.value}>
              {uiState === "idle"
                ? "Pronto"
                : uiState === "recording"
                  ? "Gravando…"
                  : uiState === "uploading"
                    ? "Enviando…"
                    : uiState === "processing"
                      ? "Processando…"
                      : "Finalizado"}
            </Text>
            {uiState === "uploading" || uiState === "processing" || saving || sharingPdf ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : null}
          </View>

          <Text style={styles.help}>
            Duração: {durationSec}s
            {Number.isFinite(maxAudioSecondsRef.current)
              ? ` · limite ${maxAudioSecondsRef.current}s`
              : ""}
          </Text>

          <View style={styles.actions}>
            {canRecord && !evolutionBlocked ? (
              <Pressable
                style={[styles.circleBtn, styles.primary]}
                onPress={() => void startRecording()}
              >
                <Ionicons name="mic" size={28} color={theme.primaryForeground} />
                <Text style={styles.circleBtnText}>Gravar</Text>
              </Pressable>
            ) : null}

            {uiState === "recording" ? (
              <Pressable
                style={[styles.circleBtn, styles.danger]}
                onPress={() => void stopRecordingAndSubmit(false)}
              >
                <Ionicons name="square" size={28} color={theme.primaryForeground} />
                <Text style={styles.circleBtnText}>Parar</Text>
              </Pressable>
            ) : null}
          </View>

          {examAttachments.length > 0 && canRecord && !evolutionBlocked ? (
            <Pressable style={styles.examOnlyBtn} onPress={() => void processExamsOnly()}>
              <Text style={styles.examOnlyBtnText}>
                Evoluir só com exame ({examAttachments.length})
              </Text>
            </Pressable>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>

        {review ? (
          <>
            <EvolutionReviewCard review={review} saved={saved} />
            {!saved && uiState === "done" && !busy ? (
              <View style={styles.enrichBox}>
                <Text style={styles.enrichTitle}>Enriquecer rascunho</Text>
                <Text style={styles.help}>
                  Acrescente áudio ou exames; a IA mescla com o texto atual antes de salvar.
                </Text>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => {
                    const base =
                      review.transcription.trim() ||
                      [review.queixa, review.diagnostico, review.conduta]
                        .filter(Boolean)
                        .join("\n\n");
                    setMergeBaseContent(base || mergeBaseContent);
                    void startRecording();
                  }}
                >
                  <Text style={styles.secondaryBtnText}>Acrescentar com áudio</Text>
                </Pressable>
                {examAttachments.length > 0 ? (
                  <Pressable
                    style={styles.outlineBtn}
                    onPress={() => {
                      const base =
                        review.transcription.trim() ||
                        [review.queixa, review.diagnostico, review.conduta]
                          .filter(Boolean)
                          .join("\n\n");
                      setMergeBaseContent(base || mergeBaseContent);
                      void processExamsOnly();
                    }}
                  >
                    <Text style={styles.outlineBtnText}>
                      Acrescentar só com exames ({examAttachments.length})
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={styles.help}>Anexe exames acima para acrescentar sem áudio.</Text>
                )}
              </View>
            ) : null}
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
                <>
                  <Pressable style={styles.secondaryBtn} onPress={() => router.push("/patients")}>
                    <Text style={styles.secondaryBtnText}>Ver pacientes</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.pdfBtn, sharingPdf && styles.btnDisabled]}
                    onPress={() => void handleSharePdf()}
                    disabled={sharingPdf}
                  >
                    <Text style={styles.pdfBtnText}>
                      {sharingPdf ? "Gerando PDF…" : "Compartilhar PDF"}
                    </Text>
                  </Pressable>
                </>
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

function createStyles(t: MobileTheme) {
  return {
    safe: { flex: 1, backgroundColor: t.background },
    container: { padding: 16, gap: 12, paddingBottom: 32 },
    header: { gap: 6 },
    title: { fontSize: 24, fontWeight: "800" as const, color: t.foreground },
    subtitle: { color: t.mutedForeground },
    tipsLink: { color: t.primary, fontWeight: "700" as const, marginTop: 6 },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 16,
      gap: 10,
      borderWidth: 1,
      borderColor: t.border,
    },
    label: { color: t.foreground, fontWeight: "700" as const },
    value: { color: t.foreground, fontWeight: "600" as const },
    help: { color: t.mutedForeground },
    mergeHint: { color: t.clinical, fontSize: 12, lineHeight: 18 },
    revisionToggle: {
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: `${t.primary}16`,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    revisionToggleText: { color: t.primary, fontWeight: "700" as const },
    revisionBox: { gap: 8 },
    revisionInput: {
      minHeight: 120,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      padding: 12,
      color: t.foreground,
      backgroundColor: t.background,
      textAlignVertical: "top" as const,
    },
    fullWidth: { alignSelf: "stretch" as const },
    enrichBox: {
      gap: 8,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
    },
    enrichTitle: { fontWeight: "800" as const, color: t.foreground, fontSize: 15 },
    rowBetween: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
    },
    actions: { flexDirection: "row" as const, gap: 12, marginTop: 8 },
    circleBtn: {
      flex: 1,
      borderRadius: 999,
      paddingVertical: 16,
      alignItems: "center" as const,
      gap: 6,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    primary: { backgroundColor: t.primary },
    danger: { backgroundColor: t.destructive },
    circleBtnText: { color: t.primaryForeground, fontWeight: "800" as const, fontSize: 14 },
    examOnlyBtn: {
      marginTop: 4,
      paddingVertical: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    examOnlyBtnText: { color: t.mutedForeground, fontWeight: "700" as const },
    error: { color: t.destructive, marginTop: 8 },
    footerActions: { gap: 10 },
    smallBtn: {
      paddingVertical: 14,
      borderRadius: 10,
      backgroundColor: t.success,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    smallBtnText: { color: t.primaryForeground, fontWeight: "800" as const },
    secondaryBtn: {
      paddingVertical: 14,
      borderRadius: 10,
      backgroundColor: t.primary,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    secondaryBtnText: { color: t.primaryForeground, fontWeight: "800" as const },
    pdfBtn: {
      paddingVertical: 14,
      borderRadius: 10,
      backgroundColor: t.primary,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    pdfBtnText: { color: t.primaryForeground, fontWeight: "800" as const },
    outlineBtn: {
      paddingVertical: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    outlineBtnText: { color: t.mutedForeground, fontWeight: "700" as const },
    btnDisabled: { opacity: 0.6 },
  };
}
