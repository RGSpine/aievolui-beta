import { useCallback, useEffect, useState } from "react";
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
import { router } from "expo-router";
import {
  ApiClientError,
  fetchDocumentQuota,
  fetchDocumentTypes,
  fetchMe,
  fetchPatients,
  generateDocument,
  type DocumentTypeRow,
  type PatientSummary,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { sharePdfFromBase64 } from "@/lib/share-pdf";

export default function DocumentsScreen() {
  const [types, setTypes] = useState<DocumentTypeRow[]>([]);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [quota, setQuota] = useState<string>("");
  const [selectedType, setSelectedType] = useState<string>("");
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [transcription, setTranscription] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const [me, t, p, q] = await Promise.all([
        fetchMe(),
        fetchDocumentTypes(),
        fetchPatients(),
        fetchDocumentQuota(),
      ]);
      setProfileName(me.name);
      setTypes(t);
      setPatients(p);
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
        professionalName: profileName ?? undefined,
      });
      await sharePdfFromBase64(result.fileName, result.pdfBase64);
      Alert.alert("Documento", "PDF gerado. Use o menu de compartilhamento do sistema.");
      void load();
    } catch (e) {
      const msg =
        e instanceof ApiClientError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : "Erro.";
      Alert.alert("Documento", msg);
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.subtitle}>{quota}</Text>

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

      <Text style={styles.label}>Texto / transcrição clínica</Text>
      <TextInput
        style={styles.input}
        multiline
        placeholder="Cole ou digite o conteúdo para gerar o PDF…"
        placeholderTextColor="#94a3b8"
        value={transcription}
        onChangeText={setTranscription}
        textAlignVertical="top"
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  error: { color: "#b91c1c", fontWeight: "600" },
  subtitle: { color: "#64748b", fontWeight: "600" },
  label: { fontSize: 13, fontWeight: "700", color: "#475569", marginTop: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#e2e8f0",
  },
  chipActive: { backgroundColor: "#2563eb" },
  chipText: { color: "#334155", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  input: {
    minHeight: 140,
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 12,
    fontSize: 15,
    color: "#0f172a",
  },
  btn: {
    backgroundColor: "#2563eb",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700" },
});
