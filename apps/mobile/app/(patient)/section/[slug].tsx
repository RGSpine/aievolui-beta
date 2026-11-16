import { useCallback, useEffect, useRef, useState } from "react";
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
import { Stack, router, useLocalSearchParams, type Href } from "expo-router";
import { Audio, InterruptionModeIOS } from "expo-av";
import * as DocumentPicker from "expo-document-picker";
import { ApiClientError } from "@/lib/api-client";
import {
  addPatientJournal,
  addPatientJournalAudio,
  fetchPatientChat,
  fetchPatientMap,
  savePatientCheck,
  sendPatientChat,
  setPatientShare,
  submitPatientIntake,
  togglePatientTask,
  updatePatientPanorama,
  updatePatientCareItem,
  type PatientChatMessage,
  type PatientMapSnapshot,
} from "@/lib/patient-api";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const TITLES: Record<string, string> = {
  captar: "Registrar consulta",
  estado: "Seu estado de saúde",
  hoje: "Como você está hoje",
  cronograma: "Cronograma de cuidado",
  relato: "O que você sentiu",
  agenda: "Sua agenda de cuidado",
  consultas: "O que foi dito nas consultas",
  linha: "Linha do cuidado",
  perguntas: "Assistente clínico",
};

/** Cópia das secções espelhada da web (`patient-map-sections.ts`). */
const SECTION_META: Record<
  string,
  { step: string; label: string; subtitle: string }
> = {
  captar: {
    step: "1 · Captar",
    label: "Registrar consulta",
    subtitle:
      "Grave o áudio (até 6 min) e, se quiser, anexe até 3 laudos. A IA organiza tudo no seu mapa.",
  },
  estado: {
    step: "2 · Agora",
    label: "Seu estado de saúde",
    subtitle:
      "Resumo geral extraído pela IA a partir das consultas e exames que você enviou.",
  },
  hoje: {
    step: "3 · Hoje",
    label: "Como você está hoje",
    subtitle:
      "Água, sono, urina, fezes e movimento. Opcional — complementa o panorama, não substitui uma consulta.",
  },
  cronograma: {
    step: "4 · Cronograma",
    label: "Cronograma de cuidado",
    subtitle:
      "Vacinas, marcos do desenvolvimento e consultas previstas por idade e fase de vida. Referência educativa.",
  },
  relato: {
    step: "5 · Relato",
    label: "O que você sentiu",
    subtitle:
      "Escreva ou grave um relato longo, separado da consulta. A IA cruza com o mapa e, se fizer sentido, indica um profissional.",
  },
  agenda: {
    step: "6 · Agenda",
    label: "Sua agenda de cuidado",
    subtitle:
      "Próximas consultas, o que já foi feito e as últimas atividades geradas pela IA.",
  },
  consultas: {
    step: "7 · Consultas",
    label: "O que foi dito nas consultas",
    subtitle:
      "Toque em cada consulta para ler a explicação, recomendações e orientações.",
  },
  linha: {
    step: "8 · Linha",
    label: "Linha do cuidado",
    subtitle:
      "Relatos e consultas na ordem em que aconteceram. Você escolhe qual profissional vê esta linha.",
  },
  perguntas: {
    step: "9 · Perguntas",
    label: "Assistente clínico",
    subtitle:
      "Pergunte sobre o que foi dito, o panorama ou o que fazer a seguir. Fontes científicas só se você pedir.",
  },
};

function formatDateOnly(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export default function PatientSectionScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const section = slug ?? "";
  const [map, setMap] = useState<PatientMapSnapshot | null>(null);
  const [messages, setMessages] = useState<PatientChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [water, setWater] = useState("");
  const [sleep, setSleep] = useState("");
  const [activity, setActivity] = useState("");
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [recording, setRecording] = useState(false);
  const [journalRecording, setJournalRecording] = useState(false);
  const journalRecRef = useRef<Audio.Recording | null>(null);
  const [editingPanorama, setEditingPanorama] = useState(false);
  const [panoramaDraft, setPanoramaDraft] = useState("");

  const load = useCallback(async () => {
    if (!TITLES[section]) {
      setError("Função desconhecida.");
      setLoading(false);
      return;
    }
    setError(null);
    try {
      if (section === "perguntas") {
        const chat = await fetchPatientChat();
        setMessages(chat.messages);
      } else if (section !== "captar") {
        const next = await fetchPatientMap(section);
        setMap(next);
        if (section === "hoje" && next.todayCheck) {
          setWater(next.todayCheck.waterMl?.toString() ?? "");
          setSleep(next.todayCheck.sleepMinutes?.toString() ?? "");
          setActivity(next.todayCheck.activityMinutes?.toString() ?? "");
        }
      }
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar.");
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onIntake(uri?: string) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      if (uri) {
        fd.append("mode", "audio");
        fd.append("audio", { uri, name: "consulta.m4a", type: "audio/mp4" } as unknown as Blob);
      } else {
        const picked = await DocumentPicker.getDocumentAsync({
          type: ["application/pdf", "image/*"],
          copyToCacheDirectory: true,
        });
        if (picked.canceled || !picked.assets[0]) return;
        const file = picked.assets[0];
        fd.append("mode", "exam");
        fd.append("file", {
          uri: file.uri,
          name: file.name ?? "laudo",
          type: file.mimeType ?? "application/pdf",
        } as unknown as Blob);
      }
      await submitPatientIntake(fd);
      Alert.alert("Mapa atualizado", "A consulta entrou no seu mapa.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao enviar.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecord() {
    if (recording) {
      const rec = recordingRef.current;
      recordingRef.current = null;
      setRecording(false);
      if (!rec) return;
      await rec.stopAndUnloadAsync().catch(() => undefined);
      const uri = rec.getURI();
      if (uri) await onIntake(uri);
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

  async function saveCheck() {
    setBusy(true);
    setError(null);
    try {
      const num = (value: string) => {
        const n = Number(value);
        return value.trim() && Number.isFinite(n) ? Math.round(n) : null;
      };
      await savePatientCheck({
        waterMl: num(water),
        sleepMinutes: num(sleep),
        activityMinutes: num(activity),
      });
      Alert.alert("Hoje", "Check-in salvo.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function savePanorama() {
    setBusy(true);
    setError(null);
    try {
      const result = await updatePatientPanorama(panoramaDraft);
      setMap((current) => (current ? { ...current, healthPanorama: result.panorama } : current));
      setEditingPanorama(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar o panorama.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleJournalRecord() {
    if (journalRecording) {
      const rec = journalRecRef.current;
      journalRecRef.current = null;
      setJournalRecording(false);
      if (!rec) return;
      await rec.stopAndUnloadAsync().catch(() => undefined);
      const uri = rec.getURI();
      if (!uri) return;
      setBusy(true);
      setError(null);
      try {
        const result = await addPatientJournalAudio({
          uri,
          note: draft.trim().length >= 4 ? draft.trim() : undefined,
        });
        setDraft("");
        setMap((current) =>
          current ? { ...current, journalEntries: result.entries } : current,
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "Não foi possível enviar o áudio.");
      } finally {
        setBusy(false);
      }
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
    journalRecRef.current = rec;
    setJournalRecording(true);
  }

  async function saveJournal() {
    const text = draft.trim();
    if (text.length < 4) return;
    setBusy(true);
    setError(null);
    try {
      const result = await addPatientJournal(text);
      setDraft("");
      setMap((current) => (current ? { ...current, journalEntries: result.entries } : current));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar o relato.");
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    const text = draft.trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    try {
      const result = await sendPatientChat(text);
      setDraft("");
      setMessages(result.messages);
    } catch (e) {
      setError(e instanceof Error ? e.message : "O assistente não respondeu.");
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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: TITLES[section] ?? "Mapa" }} />
      {SECTION_META[section] ? (
        <View style={styles.sectionHeader}>
          <Text style={styles.step}>{SECTION_META[section].step}</Text>
          <Text style={styles.sectionTitle}>{SECTION_META[section].label}</Text>
          <Text style={styles.sectionSubtitle}>{SECTION_META[section].subtitle}</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {section === "captar" ? (
        <View style={styles.gap}>
          <Text style={styles.body}>
            Grave o que o profissional disse (até 6 minutos) ou envie um laudo. A IA organiza no mapa.
            Não substitui a consulta.
          </Text>
          <Pressable style={styles.primary} disabled={busy} onPress={() => void toggleRecord()}>
            <Text style={styles.primaryText}>{recording ? "Parar e enviar" : "Gravar consulta"}</Text>
          </Pressable>
          <Pressable style={styles.secondary} disabled={busy || recording} onPress={() => void onIntake()}>
            <Text style={styles.secondaryText}>Anexar laudo</Text>
          </Pressable>
        </View>
      ) : null}

      {section === "estado" && map ? (
        <View style={styles.gap}>
          {map.healthPanorama?.trim() ? (
            <>
              <Text style={styles.body}>{map.healthPanorama}</Text>
              <Pressable
                style={styles.secondary}
                onPress={() => setEditingPanorama(true)}
              >
                <Text style={styles.secondaryText}>Corrigir panorama</Text>
              </Pressable>
              {editingPanorama ? (
                <View style={styles.gap}>
                  <TextInput
                    style={[styles.input, styles.multiline]}
                    multiline
                    value={panoramaDraft}
                    onChangeText={setPanoramaDraft}
                    placeholder="Ajuste o texto do seu estado de saúde"
                    placeholderTextColor={theme.mutedForeground}
                  />
                  <View style={styles.row}>
                    <Pressable
                      style={[styles.primary, styles.flex1]}
                      disabled={busy}
                      onPress={() => void savePanorama()}
                    >
                      <Text style={styles.primaryText}>{busy ? "Guardando…" : "Guardar"}</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.secondary, styles.flex1]}
                      onPress={() => setEditingPanorama(false)}
                    >
                      <Text style={styles.secondaryText}>Cancelar</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.body}>
                Ainda sem panorama. A IA monta uma visão clara depois da primeira consulta.
              </Text>
              <Pressable
                style={styles.primary}
                onPress={() => router.push("/(patient)/section/captar" as Href)}
              >
                <Text style={styles.primaryText}>Registrar consulta</Text>
              </Pressable>
            </View>
          )}
          {map.tasks.length > 0 ? (
            <Text style={styles.cardTitle}>Atividades do cuidado</Text>
          ) : null}
          {map.tasks.map((task) => (
            <Pressable
              key={task.id}
              style={styles.card}
              onPress={() => {
                void togglePatientTask(task.id, !task.isCompleted).then(() => load());
              }}
            >
              <Text style={styles.cardTitle}>{task.isCompleted ? "✓ " : "○ "}{task.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {section === "hoje" ? (
        <View style={styles.gap}>
          <Text style={styles.label}>Água (ml)</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={water} onChangeText={setWater} placeholder="0" placeholderTextColor={theme.mutedForeground} />
          <Text style={styles.label}>Sono (minutos)</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={sleep} onChangeText={setSleep} placeholder="0" placeholderTextColor={theme.mutedForeground} />
          <Text style={styles.label}>Movimento (minutos)</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={activity} onChangeText={setActivity} placeholder="0" placeholderTextColor={theme.mutedForeground} />
          <Pressable style={styles.primary} disabled={busy} onPress={() => void saveCheck()}>
            <Text style={styles.primaryText}>{busy ? "Salvando…" : "Salvar o dia"}</Text>
          </Pressable>
        </View>
      ) : null}

      {section === "cronograma" && map ? (
        <View style={styles.gap}>
          {!map.careSchedule || map.careSchedule.length === 0 ? (
            <Text style={styles.body}>
              Nenhum item no cronograma. Informe a data de nascimento ou o ciclo
              de vida no perfil para gerar vacinas, marcos e consultas previstas.
            </Text>
          ) : null}
          {(map.careSchedule ?? []).map((item) => {
            const done = item.status === "DONE";
            return (
              <Pressable
                key={item.id}
                style={styles.card}
                onPress={() =>
                  void updatePatientCareItem(item.id, done ? "PENDING" : "DONE").then(
                    () => load(),
                  )
                }
              >
                <Text style={styles.cardTitle}>
                  {done ? "✓ " : "○ "}
                  {item.title}
                </Text>
                <Text style={styles.meta}>
                  {item.kind === "VACCINE"
                    ? "Vacina"
                    : item.kind === "MILESTONE"
                      ? "Marco"
                      : item.kind === "APPOINTMENT"
                        ? "Consulta"
                        : "Item"}
                  {item.dueAt ? ` · previsto para ${formatDateOnly(item.dueAt)}` : ""}
                </Text>
                {item.description ? (
                  <Text style={styles.body} numberOfLines={3}>
                    {item.description}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
          <Text style={styles.meta}>
            Referência educativa (PNI, marcos, pré-natal). A caderneta e a
            orientação do profissional prevalecem.
          </Text>
        </View>
      ) : null}

      {section === "relato" && map ? (
        <View style={styles.gap}>
          <TextInput
            style={[styles.input, styles.multiline]}
            multiline
            value={draft}
            onChangeText={setDraft}
            placeholder="Como você está se sentindo?"
            placeholderTextColor={theme.mutedForeground}
          />
          <Pressable style={styles.primary} disabled={busy} onPress={() => void saveJournal()}>
            <Text style={styles.primaryText}>Guardar texto</Text>
          </Pressable>
          <Pressable
            style={styles.secondary}
            disabled={busy}
            onPress={() => void toggleJournalRecord()}
          >
            <Text style={styles.secondaryText}>
              {journalRecording
                ? "Parar e transcrever"
                : busy
                  ? "Transcrevendo…"
                  : "Gravar relato em áudio (até 10 min)"}
            </Text>
          </Pressable>
          <Text style={styles.meta}>
            O áudio vira o texto do diário. Se você já escreveu acima, os dois entram juntos.
          </Text>
          {map.journalEntries.map((entry) => (
            <View key={entry.id} style={styles.card}>
              <Text style={styles.meta}>{formatWhen(entry.createdAt)}</Text>
              <Text style={styles.body}>{entry.body}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {section === "agenda" && map ? (
        <View style={styles.gap}>
          <Pressable style={styles.primary} onPress={() => router.push("/(patient)/vitrine" as Href)}>
            <Text style={styles.primaryText}>Marcar na vitrine</Text>
          </Pressable>
          <Text style={styles.cardTitle}>Próximas</Text>
          {map.upcomingAppointments.length === 0 ? <Text style={styles.body}>Nenhuma consulta marcada.</Text> : null}
          {map.upcomingAppointments.map((item) => (
            <View key={item.id} style={styles.card}>
              <Text style={styles.cardTitle}>{item.professionalName}</Text>
              <Text style={styles.meta}>{formatWhen(item.datetime)}{item.specialty ? ` · ${item.specialty}` : ""}</Text>
            </View>
          ))}
          <Text style={styles.cardTitle}>Já realizadas</Text>
          {map.pastAppointments.map((item) => (
            <View key={item.id} style={styles.card}>
              <Text style={styles.cardTitle}>{item.professionalName}</Text>
              <Text style={styles.meta}>{formatWhen(item.datetime)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {section === "consultas" && map ? (
        <View style={styles.gap}>
          {map.consultations.length === 0 ? <Text style={styles.body}>Nenhuma consulta registrada.</Text> : null}
          {map.consultations.map((item) => (
            <View key={item.id} style={styles.card}>
              <Text style={styles.meta}>{formatWhen(item.createdAt)}{item.professionalName ? ` · ${item.professionalName}` : ""}</Text>
              <Text style={styles.body}>{item.translatedExplanation}</Text>
              {item.orientations.map((line) => (
                <Text key={line} style={styles.meta}>• {line}</Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}

      {section === "linha" && map ? (
        <View style={styles.gap}>
          {map.careTimeline.map((event) => (
            <View key={event.id} style={styles.card}>
              <Text style={styles.meta}>{formatWhen(event.at)} · {event.title}</Text>
              <Text style={styles.body} numberOfLines={6}>{event.body}</Text>
            </View>
          ))}
          <Text style={styles.cardTitle}>Quem pode ver esta linha</Text>
          {map.shareCandidates.length === 0 ? (
            <Text style={styles.body}>Quando você tiver uma consulta marcada, o profissional aparece aqui.</Text>
          ) : null}
          {map.shareCandidates.map((person) => (
            <Pressable
              key={person.professionalProfileId}
              style={styles.card}
              onPress={() => {
                void setPatientShare(person.professionalProfileId, !person.shared).then((result) => {
                  setMap((current) => (current ? { ...current, shareCandidates: result.candidates } : current));
                });
              }}
            >
              <Text style={styles.cardTitle}>{person.shared ? "Visível · " : "Oculto · "}{person.name}</Text>
              {person.specialty ? <Text style={styles.meta}>{person.specialty}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}

      {section === "perguntas" ? (
        <View style={styles.gap}>
          <Text style={styles.body}>
            Pergunte sobre o que foi dito, o panorama ou o que fazer a seguir. Fontes científicas só
            aparecem se você pedir.
          </Text>
          {messages.map((message) => (
            <View key={message.id} style={message.role === "user" ? styles.mine : styles.card}>
              <Text style={message.role === "user" ? styles.mineText : styles.body}>{message.content}</Text>
              {message.citations?.map((cite) => (
                <Pressable key={cite.id} onPress={() => void Linking.openURL(cite.url)}>
                  <Text style={styles.link}>{cite.title}</Text>
                </Pressable>
              ))}
              {message.professionalSuggestions?.map((person) => (
                <Text key={person.name} style={styles.meta}>{person.name}{person.specialty ? ` · ${person.specialty}` : ""}</Text>
              ))}
            </View>
          ))}
          <TextInput
            style={[styles.input, styles.multiline]}
            multiline
            value={draft}
            onChangeText={setDraft}
            placeholder="Sua pergunta"
            placeholderTextColor={theme.mutedForeground}
          />
          <Pressable style={styles.primary} disabled={busy} onPress={() => void ask()}>
            <Text style={styles.primaryText}>{busy ? "Pensando…" : "Perguntar"}</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, paddingBottom: 40 },
    center: { flex: 1, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: t.background },
    gap: { gap: 10 },
    sectionHeader: {
      gap: 4,
      marginBottom: 12,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
    },
    step: {
      color: t.clinical,
      fontSize: 12,
      fontWeight: "700" as const,
      textTransform: "uppercase" as const,
      letterSpacing: 0.8,
    },
    sectionTitle: { color: t.foreground, fontSize: 20, fontWeight: "700" as const },
    sectionSubtitle: { color: t.mutedForeground, fontSize: 14, lineHeight: 20 },
    body: { color: t.foreground, fontSize: 15, lineHeight: 22 },
    meta: { color: t.mutedForeground, fontSize: 13 },
    error: { color: t.destructive, marginBottom: 8 },
    label: { color: t.mutedForeground, fontSize: 13, fontWeight: "700" as const },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 12,
      gap: 4,
      borderWidth: 1,
      borderColor: t.border,
    },
    cardTitle: { color: t.foreground, fontWeight: "700" as const, fontSize: 15 },
    empty: {
      gap: 10,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderStyle: "dashed" as const,
      borderColor: t.border,
      backgroundColor: t.card,
    },
    mine: { backgroundColor: t.primary, borderRadius: 12, padding: 12, gap: 6 },
    mineText: { color: t.primaryForeground, fontSize: 15, lineHeight: 22 },
    link: { color: t.clinical, textDecorationLine: "underline" as const, fontSize: 13 },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      color: t.foreground,
      paddingHorizontal: 12,
      minHeight: clinicalCalmTouch.minSizePx,
      fontSize: 16,
    },
    multiline: { minHeight: 96, textAlignVertical: "top" as const, paddingVertical: 10 },
    primary: {
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    secondary: {
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderWidth: 1,
      borderColor: t.border,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const },
    row: { flexDirection: "row" as const, gap: 8 },
    flex1: { flex: 1 },
  };
}
