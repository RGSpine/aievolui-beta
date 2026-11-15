import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Audio, InterruptionModeIOS } from "expo-av";
import * as DocumentPicker from "expo-document-picker";
import {
  ApiClientError,
  deleteDocumentTemplate,
  extractDocumentSummary,
  fetchDocumentQuota,
  fetchDocumentTemplates,
  fetchDocumentTypes,
  fetchEvolutionJob,
  fetchMe,
  fetchPatients,
  generateEvolution,
  generateDocument,
  reviseDocumentDraft,
  signUpload,
  uploadDocumentTemplate,
  type DocumentTemplateRow,
  type DocumentTypeRow,
  type EvolutionAsyncPayload,
  type PatientSummary,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";
import { getLocalFileSize, putLocalFileToSignedUrl } from "@/lib/local-file-upload";
import { mimeFromAudioUri } from "@/lib/mime-audio";
import { sharePdfFromBase64 } from "@/lib/share-pdf";

const MERGE_AUDIO_MARKER = "\n\n--- Informações adicionais (áudio) ---\n";

function parseEvolutionText(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const d = raw as Record<string, unknown>;
  const parts = [
    typeof d.transcricao_corrigida === "string" ? d.transcricao_corrigida : "",
    typeof d.queixa === "string" ? d.queixa : "",
    typeof d.conduta === "string" ? d.conduta : "",
  ].filter(Boolean);
  return parts.join("\n\n").trim();
}

export default function DocumentsScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [types, setTypes] = useState<DocumentTypeRow[]>([]);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplateRow[]>([]);
  const [quota, setQuota] = useState<string>("");
  const [selectedType, setSelectedType] = useState<string>("");
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [transcription, setTranscription] = useState("");
  const [destinationEmail, setDestinationEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);
  const [docRecording, setDocRecording] = useState<Audio.Recording | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const templatesForType = useMemo(
    () => templates.filter((t) => t.documentType === selectedType),
    [templates, selectedType],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const [me, t, p, q, tpl] = await Promise.all([
        fetchMe(),
        fetchDocumentTypes(),
        fetchPatients(),
        fetchDocumentQuota(),
        fetchDocumentTemplates(),
      ]);
      setProfileName(me.name);
      setTypes(t);
      setPatients(p);
      setTemplates(tpl);
      setSelectedType(t[0]?.key ?? "");
      setSelectedPatientId(p[0]?.id ?? "");
      setQuota(
        q.unlimited
          ? "Documentos IA: ilimitado (plano pago)"
          : `Documentos IA: ${q.usedThisMonth}/${q.limitThisMonth ?? 0} este mês`,
      );
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar documentos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRevise() {
    if (!selectedType || transcription.trim().length < 1) {
      Alert.alert("Documento", "Informe um rascunho para revisar.");
      return;
    }
    setRevising(true);
    try {
      const result = await reviseDocumentDraft({
        content: transcription.trim(),
        documentType: selectedType,
        patientId: selectedPatientId || undefined,
        hasMergedAudioOrFileSections: transcription.includes(MERGE_AUDIO_MARKER),
      });
      setTranscription(result.body);
      Alert.alert(
        "Revisão IA",
        result.usedEvolutionContext
          ? "Texto expandido com base nas evoluções do paciente."
          : "Rascunho revisado.",
      );
    } catch (e) {
      Alert.alert("Revisão IA", e instanceof ApiClientError ? e.message : "Erro na revisão.");
    } finally {
      setRevising(false);
    }
  }

  async function handleExtractSummary() {
    if (!selectedPatientId || !selectedType) {
      Alert.alert("Documento", "Selecione paciente e tipo.");
      return;
    }
    setExtracting(true);
    try {
      const result = await extractDocumentSummary({
        patientId: selectedPatientId,
        documentType: selectedType,
      });
      setTranscription(result.body);
      Alert.alert("Resumo clínico", "Texto-base gerado a partir das evoluções.");
    } catch (e) {
      Alert.alert("Resumo clínico", e instanceof ApiClientError ? e.message : "Erro ao extrair.");
    } finally {
      setExtracting(false);
    }
  }

  async function pollEvolutionJob(jobId: string): Promise<string> {
    const started = Date.now();
    while (Date.now() - started < 120_000) {
      const job = await fetchEvolutionJob(jobId);
      if (job.status === "SUCCEEDED") return parseEvolutionText(job.result);
      if (job.status === "FAILED") throw new Error(job.error);
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("Tempo limite ao processar áudio.");
  }

  async function processAudioUri(uri: string) {
    setEnriching(true);
    try {
      const sizeBytes = await getLocalFileSize(uri);
      const contentType = mimeFromAudioUri(uri);
      const signed = await signUpload({ kind: "audio", contentType, sizeBytes });
      await putLocalFileToSignedUrl({
        uri,
        signedUrl: signed.signedUrl,
        contentType: signed.contentType,
      });

      const fd = new FormData();
      fd.append("audioStoragePath", signed.path);
      fd.append("mergeMode", "true");
      fd.append("existingContent", transcription || "");
      const evolution = await generateEvolution(fd);
      let merged = "";
      if ("async" in evolution && (evolution as EvolutionAsyncPayload).async) {
        merged = await pollEvolutionJob((evolution as EvolutionAsyncPayload).jobId);
      } else {
        merged = parseEvolutionText(evolution);
      }
      if (!merged) throw new Error("IA não retornou texto.");
      setTranscription((prev) =>
        prev.trim()
          ? `${prev.trim()}${MERGE_AUDIO_MARKER}${merged}`
          : merged,
      );
      Alert.alert("Áudio", "Conteúdo integrado ao rascunho.");
    } catch (e) {
      Alert.alert("Áudio", e instanceof Error ? e.message : "Erro ao enriquecer.");
    } finally {
      setEnriching(false);
    }
  }

  async function handleAudioEnrichment() {
    if (docRecording) {
      try {
        await docRecording.stopAndUnloadAsync();
      } catch {
        // ignore
      }
      const uri = docRecording.getURI();
      setDocRecording(null);
      if (!uri) {
        Alert.alert("Áudio", "Gravação inválida.");
        return;
      }
      await processAudioUri(uri);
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
    setDocRecording(rec);
  }

  async function handleFileEnrichment() {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;

    setEnriching(true);
    try {
      const asset = picked.assets[0];
      const sizeBytes = asset.size ?? (await getLocalFileSize(asset.uri));
      const contentType = asset.mimeType ?? "image/jpeg";
      const signed = await signUpload({ kind: "exam", contentType, sizeBytes });
      await putLocalFileToSignedUrl({
        uri: asset.uri,
        signedUrl: signed.signedUrl,
        contentType: signed.contentType,
      });

      const fd = new FormData();
      fd.append("examStoragePaths", JSON.stringify([signed.path]));
      fd.append("mergeMode", "true");
      fd.append("existingContent", transcription || "");
      const evolution = await generateEvolution(fd);
      let merged = "";
      if ("async" in evolution && (evolution as EvolutionAsyncPayload).async) {
        merged = await pollEvolutionJob((evolution as EvolutionAsyncPayload).jobId);
      } else {
        merged = parseEvolutionText(evolution);
      }
      if (!merged) throw new Error("IA não retornou texto.");
      setTranscription((prev) =>
        prev.trim()
          ? `${prev.trim()}\n\n--- Exames / anexos ---\n${merged}`
          : merged,
      );
      Alert.alert("Anexo", "Conteúdo integrado ao rascunho.");
    } catch (e) {
      Alert.alert("Anexo", e instanceof Error ? e.message : "Erro ao processar arquivo.");
    } finally {
      setEnriching(false);
    }
  }

  async function handleGenerate() {
    if (!selectedPatientId || !selectedType || transcription.trim().length < 10) {
      Alert.alert("Documento", "Selecione paciente, tipo e informe o texto clínico (mín. 10 caracteres).");
      return;
    }
    setGenerating(true);
    try {
      const result = await generateDocument({
        patientId: selectedPatientId,
        documentType: selectedType,
        transcription: transcription.trim(),
        destinationEmail: destinationEmail.trim() || undefined,
        professionalName: profileName ?? undefined,
      });
      await sharePdfFromBase64(result.fileName, result.pdfBase64);
      const patientIdForFolder = selectedPatientId;
      if (result.examId) {
        Alert.alert(
          "Documento",
          "PDF gerado e guardado na pasta do paciente. Use o menu de compartilhamento do sistema.",
          [
            { text: "OK" },
            {
              text: "Abrir pasta",
              onPress: () => router.push(`/patients/${patientIdForFolder}` as Href),
            },
          ],
        );
      } else {
        Alert.alert("Documento", "PDF gerado. Use o menu de compartilhamento do sistema.");
      }
      void load();
    } catch (e) {
      const msg =
        e instanceof ApiClientError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : "Erro.";
      Alert.alert("Documento", msg);
    } finally {
      setGenerating(false);
    }
  }


  async function handleUploadTemplate() {
    if (!selectedType) {
      Alert.alert("Modelos", "Escolha o tipo de documento primeiro.");
      return;
    }
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    setTemplateBusy(true);
    try {
      const next = await uploadDocumentTemplate({
        documentType: selectedType,
        label: asset.name,
        uri: asset.uri,
        fileName: asset.name || "modelo.pdf",
        mimeType: asset.mimeType || "application/pdf",
      });
      setTemplates(next);
      Alert.alert("Modelos", "Modelo guardado.");
    } catch (e) {
      Alert.alert("Modelos", e instanceof Error ? e.message : "Falha no upload.");
    } finally {
      setTemplateBusy(false);
    }
  }

  function confirmDeleteTemplate(tpl: DocumentTemplateRow) {
    Alert.alert("Remover modelo", tpl.label ?? tpl.fileType, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Remover",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setTemplateBusy(true);
            try {
              await deleteDocumentTemplate(tpl.id);
              setTemplates(await fetchDocumentTemplates());
            } catch (e) {
              Alert.alert("Modelos", e instanceof Error ? e.message : "Falha ao remover.");
            } finally {
              setTemplateBusy(false);
            }
          })();
        },
      },
    ]);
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
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <Ionicons name="document-text-outline" size={20} color={theme.primary} />
          <Text style={styles.headerTitle}>Gerar documento</Text>
        </View>
        <Text style={styles.subtitle}>{quota}</Text>
      </View>

      <Text style={styles.label}>Tipo de documento</Text>
      <View style={styles.chips}>
        {types.map((t) => (
          <Pressable
            key={t.key}
            style={[styles.chip, selectedType === t.key && styles.chipActive]}
            onPress={() => setSelectedType(t.key)}
          >
            <Text style={[styles.chipText, selectedType === t.key && styles.chipTextActive]}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Paciente</Text>
      <View style={styles.chips}>
        {patients.map((p) => (
          <Pressable
            key={p.id}
            style={[styles.chip, selectedPatientId === p.id && styles.chipActive]}
            onPress={() => setSelectedPatientId(p.id)}
          >
            <Text style={[styles.chipText, selectedPatientId === p.id && styles.chipTextActive]}>
              {p.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          Modelos de referência ({templatesForType.length})
        </Text>
        {templatesForType.length === 0 ? (
          <Text style={styles.muted}>
            Nenhum modelo neste tipo. Envie um PDF ou imagem (máx. 6 MB) para a IA seguir o
            seu padrão.
          </Text>
        ) : (
          templatesForType.map((tpl) => (
            <Pressable
              key={tpl.id}
              onLongPress={() => confirmDeleteTemplate(tpl)}
              disabled={templateBusy}
            >
              <Text style={styles.templateRow} numberOfLines={1}>
                • {tpl.label ?? tpl.fileType} — segurar p/ apagar
              </Text>
            </Pressable>
          ))
        )}
        <Pressable
          style={[styles.toolBtnSecondary, templateBusy && styles.btnDisabled]}
          onPress={() => void handleUploadTemplate()}
          disabled={templateBusy}
        >
          <Text style={styles.toolBtnSecondaryText}>
            {templateBusy ? "A guardar…" : "+ Enviar modelo"}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Texto / transcrição clínica</Text>
      <TextInput
        style={styles.input}
        multiline
        placeholder="Cole ou digite o conteúdo para gerar o PDF…"
        placeholderTextColor={theme.mutedForeground}
        value={transcription}
        onChangeText={setTranscription}
        textAlignVertical="top"
      />

      <View style={styles.toolRow}>
        <Pressable
          style={[styles.toolBtn, revising && styles.btnDisabled]}
          onPress={() => void handleRevise()}
          disabled={revising}
        >
          <Text style={styles.toolBtnText}>{revising ? "Revisando…" : "Revisar com IA"}</Text>
        </Pressable>
        <Pressable
          style={[styles.toolBtn, extracting && styles.btnDisabled]}
          onPress={() => void handleExtractSummary()}
          disabled={extracting}
        >
          <Text style={styles.toolBtnText}>
            {extracting ? "Extraindo…" : "Das evoluções"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.toolRow}>
        <Pressable
          style={[styles.toolBtnSecondary, (enriching || docRecording) && styles.btnDisabled]}
          onPress={() => void handleAudioEnrichment()}
          disabled={enriching}
        >
          <Text style={styles.toolBtnSecondaryText}>
            {docRecording ? "Parar áudio" : enriching ? "Processando…" : "+ Áudio"}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.toolBtnSecondary, enriching && styles.btnDisabled]}
          onPress={() => void handleFileEnrichment()}
          disabled={enriching}
        >
          <Text style={styles.toolBtnSecondaryText}>+ Anexo</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>E-mail de destino (opcional)</Text>
      <TextInput
        style={styles.emailInput}
        placeholder="enviar@exemplo.com"
        placeholderTextColor={theme.mutedForeground}
        value={destinationEmail}
        onChangeText={setDestinationEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <Pressable
        style={[styles.btn, generating && styles.btnDisabled]}
        onPress={() => void handleGenerate()}
        disabled={generating}
      >
        <Text style={styles.btnText}>{generating ? "Gerando…" : "Gerar PDF e compartilhar"}</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 12, paddingBottom: 32 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    error: { color: t.destructive, fontWeight: "600" as const },
    headerCard: {
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 14,
      gap: 6,
    },
    headerRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
    headerTitle: { fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    subtitle: { color: t.mutedForeground, fontWeight: "600" as const },
    label: { fontSize: 13, fontWeight: "700" as const, color: t.mutedForeground, marginTop: 8 },
    chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: t.border,
    },
    chipActive: { backgroundColor: t.primary },
    chipText: { color: t.foreground, fontSize: 13, fontWeight: "600" as const },
    chipTextActive: { color: t.primaryForeground },
    card: {
      backgroundColor: t.card,
      borderRadius: 10,
      padding: 12,
      gap: 4,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
    },
    cardTitle: {
      fontSize: 12,
      fontWeight: "700" as const,
      color: t.mutedForeground,
      textTransform: "uppercase" as const,
    },
    muted: { color: t.mutedForeground, fontSize: 13, marginBottom: 6 },
    templateRow: { fontSize: 13, color: t.foreground },
    input: {
      minHeight: 140,
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      fontSize: 15,
      color: t.foreground,
    },
    emailInput: {
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      fontSize: 15,
      color: t.foreground,
    },
    toolRow: { flexDirection: "row" as const, gap: 8 },
    toolBtn: {
      flex: 1,
      backgroundColor: t.primary,
      borderRadius: 10,
      padding: 12,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    toolBtnText: { color: t.primaryForeground, fontWeight: "700" as const, fontSize: 13 },
    toolBtnSecondary: {
      flex: 1,
      backgroundColor: t.border,
      borderRadius: 10,
      padding: 12,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    toolBtnSecondaryText: { color: t.foreground, fontWeight: "700" as const, fontSize: 13 },
    btn: {
      backgroundColor: t.primary,
      borderRadius: 10,
      padding: 16,
      alignItems: "center" as const,
      marginTop: 8,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    btnDisabled: { opacity: 0.6 },
    btnText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
