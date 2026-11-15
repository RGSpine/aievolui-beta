import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Audio, InterruptionModeIOS } from "expo-av";
import {
  ApiClientError,
  clearClinicalChatSession,
  fetchClinicalChatQuota,
  fetchClinicalChatSession,
  sendClinicalChatAudio,
  sendClinicalChatMessage,
  type ClinicalChatMessage,
  type ClinicalChatQuota,
  type ClinicalChatSession,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function quotaLabel(quota: ClinicalChatQuota | null): string | null {
  if (!quota) return null;
  if (quota.unlimited) return "Buscas de evidência: sem limite neste plano.";
  if (quota.limitThisMonth == null) return null;
  return `Evidências neste mês: ${quota.usedThisMonth} de ${quota.limitThisMonth}.`;
}

export default function ClinicalChatThreadScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const [session, setSession] = useState<ClinicalChatSession | null>(null);
  const [quotaText, setQuotaText] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ClinicalChatMessage>>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);

  const load = useCallback(async () => {
    if (!patientId) return;
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const [next, quota] = await Promise.all([
        fetchClinicalChatSession(patientId),
        fetchClinicalChatQuota().catch(() => null),
      ]);
      setSession(next);
      if (quota) setQuotaText(quotaLabel(quota));
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar a conversa.");
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSendText() {
    const text = draft.trim();
    if (!patientId || !text || sending) return;
    setSending(true);
    setError(null);
    try {
      const reply = await sendClinicalChatMessage({ patientId, text });
      setDraft("");
      setQuotaText(quotaLabel(reply.evidenceQuota));
      await load();
      if (reply.evidenceQuotaExceeded) {
        Alert.alert(
          "Cota de evidências",
          "A cota mensal de buscas externas foi atingida. A Ester respondeu só com o prontuário.",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao enviar a pergunta.");
    } finally {
      setSending(false);
    }
  }

  async function startRecording() {
    if (sending || recording) return;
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
    if (!rec || !patientId) return;
    recordingRef.current = null;
    setRecording(null);
    let uri: string | null = null;
    try {
      await rec.stopAndUnloadAsync();
      uri = rec.getURI();
    } catch {
      uri = rec.getURI();
    }
    if (!uri) {
      setError("Não foi possível ler o áudio gravado.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("patientId", patientId);
      fd.append("audio", {
        uri,
        name: "pergunta-clinica.m4a",
        type: "audio/mp4",
      } as unknown as Blob);
      const reply = await sendClinicalChatAudio(fd);
      setQuotaText(quotaLabel(reply.evidenceQuota));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao enviar o áudio.");
    } finally {
      setSending(false);
    }
  }

  function confirmClear() {
    if (!patientId || sending) return;
    Alert.alert(
      "Nova conversa",
      "Apaga o histórico desta conversa com a Ester. O prontuário do paciente permanece.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Apagar",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await clearClinicalChatSession(patientId);
                await load();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Erro ao limpar a conversa.");
              }
            })();
          },
        },
      ],
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Conversa indisponível."}</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={88}
    >
      <Stack.Screen options={{ title: session.patient.name }} />
      <View style={styles.metaBar}>
        <Text style={styles.meta}>
          A Ester usa as últimas {session.meta.aiContextMessageLimit} mensagens. O histórico fica
          visível por até {session.meta.retentionMonths} meses.
        </Text>
        {quotaText ? <Text style={styles.meta}>{quotaText}</Text> : null}
        <Pressable onPress={confirmClear} hitSlop={8}>
          <Text style={styles.clear}>Nova conversa</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.errorInline}>{error}</Text> : null}
      <FlatList
        ref={listRef}
        data={session.messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <Text style={styles.empty}>
            Pergunte sobre evoluções, exames ou conduta de {session.patient.name}.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={item.role === "user" ? styles.bubbleUser : styles.bubbleAssistant}>
            <Text style={item.role === "user" ? styles.roleOnPrimary : styles.role}>
              {item.role === "user" ? "Você" : "Ester"}
            </Text>
            <Text style={item.role === "user" ? styles.bubbleTextOnPrimary : styles.bubbleText}>
              {item.content}
            </Text>
            {item.citations && item.citations.length > 0 ? (
              <View style={styles.cites}>
                {item.citations.map((cite) => (
                  <Pressable key={cite.id} onPress={() => void Linking.openURL(cite.url)}>
                    <Text style={styles.cite}>
                      {cite.source === "pubmed" ? "PubMed" : "Fonte"} · {cite.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        )}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Pergunta clínica…"
          placeholderTextColor={theme.mutedForeground}
          value={draft}
          onChangeText={setDraft}
          multiline
          editable={!sending && !recording}
        />
        <View style={styles.actions}>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => void (recording ? stopRecording() : startRecording())}
            disabled={sending}
          >
            <Text style={styles.secondaryBtnText}>{recording ? "Enviar áudio" : "Áudio"}</Text>
          </Pressable>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => void onSendText()}
            disabled={sending || !draft.trim() || !!recording}
          >
            {sending ? (
              <ActivityIndicator color={theme.primaryForeground} />
            ) : (
              <Text style={styles.primaryBtnText}>Enviar</Text>
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    center: {
      flex: 1,
      justifyContent: "center" as const,
      alignItems: "center" as const,
      padding: 24,
      backgroundColor: t.background,
    },
    metaBar: { paddingHorizontal: 16, paddingTop: 10, gap: 4 },
    meta: { fontSize: 12, color: t.mutedForeground, lineHeight: 18 },
    clear: { fontSize: 13, fontWeight: "700" as const, color: t.primary, paddingVertical: 4 },
    error: { color: t.destructive, textAlign: "center" as const },
    errorInline: { color: t.destructive, paddingHorizontal: 16, paddingTop: 6 },
    list: { padding: 16, gap: 10, flexGrow: 1 },
    empty: { color: t.mutedForeground, textAlign: "center" as const, marginTop: 32 },
    bubbleUser: {
      alignSelf: "flex-end" as const,
      maxWidth: "88%" as const,
      backgroundColor: t.primary,
      borderRadius: 14,
      padding: 12,
      gap: 4,
    },
    bubbleAssistant: {
      alignSelf: "flex-start" as const,
      maxWidth: "88%" as const,
      backgroundColor: t.card,
      borderRadius: 14,
      padding: 12,
      gap: 4,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
    },
    role: { fontSize: 11, fontWeight: "700" as const, color: t.mutedForeground },
    roleOnPrimary: { fontSize: 11, fontWeight: "700" as const, color: t.primaryForeground },
    bubbleText: { fontSize: 15, lineHeight: 22, color: t.foreground },
    bubbleTextOnPrimary: { fontSize: 15, lineHeight: 22, color: t.primaryForeground },
    cites: { gap: 6, marginTop: 6 },
    cite: { fontSize: 13, color: t.clinical, textDecorationLine: "underline" as const },
    composer: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
      padding: 12,
      gap: 8,
      backgroundColor: t.card,
    },
    input: {
      minHeight: clinicalCalmTouch.minSizePx,
      maxHeight: 120,
      color: t.foreground,
      fontSize: 16,
    },
    actions: { flexDirection: "row" as const, gap: 8 },
    primaryBtn: {
      flex: 1,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryBtnText: { color: t.primaryForeground, fontWeight: "700" as const },
    secondaryBtn: {
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 14,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    secondaryBtnText: { color: t.foreground, fontWeight: "700" as const },
  };
}
