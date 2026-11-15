import { useCallback, useEffect, useState } from "react";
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
import { router } from "expo-router";
import {
  ApiClientError,
  fetchSupportMeta,
  sendSupportMessage,
  type SupportMeta,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Category = SupportMeta["categories"][number]["value"];

export default function SupportScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [meta, setMeta] = useState<SupportMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>("feedback");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const data = await fetchSupportMeta();
      setMeta(data);
      setCategory(data.categories[0]?.value ?? "feedback");
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível abrir o suporte.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    if (subject.trim().length < 2 || message.trim().length < 10) {
      setError("Preencha o assunto e uma mensagem com pelo menos 10 caracteres.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendSupportMessage({
        category: category as "feedback" | "bug" | "duvida" | "reclamacao" | "sugestao",
        subject: subject.trim(),
        message: message.trim(),
      });
      setSent(true);
      setSubject("");
      setMessage("");
      Alert.alert("Enviado", "Recebemos sua mensagem. Responderemos por e-mail.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar.");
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
      <Text style={styles.title}>Suporte & Feedback</Text>
      <Text style={styles.hint}>
        {meta?.prioritySupport
          ? "Como assinante Premium, você tem atendimento prioritário no WhatsApp. Também pode enviar por e-mail."
          : "Dúvidas, sugestões ou problemas. Respondemos por e-mail."}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {meta?.prioritySupport && meta.whatsappUrl ? (
        <Pressable style={styles.whatsapp} onPress={() => void Linking.openURL(meta.whatsappUrl!)}>
          <Text style={styles.whatsappText}>WhatsApp prioritário</Text>
          <Text style={styles.muted}>Resposta {meta.prioritySlaLabel}</Text>
        </Pressable>
      ) : null}

      <Text style={styles.section}>Categoria</Text>
      <View style={styles.row}>
        {(meta?.categories ?? []).map((item) => (
          <Pressable
            key={item.value}
            style={category === item.value ? styles.chipOn : styles.chip}
            onPress={() => setCategory(item.value)}
          >
            <Text style={category === item.value ? styles.chipTextOn : styles.chipText}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Assunto</Text>
      <TextInput
        style={styles.input}
        value={subject}
        onChangeText={setSubject}
        placeholder="Resumo do assunto"
        placeholderTextColor={theme.mutedForeground}
      />

      <Text style={styles.label}>Mensagem</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={message}
        onChangeText={setMessage}
        placeholder="Descreva com detalhes"
        placeholderTextColor={theme.mutedForeground}
        multiline
      />

      <Pressable style={styles.primary} disabled={busy} onPress={() => void submit()}>
        <Text style={styles.primaryText}>{busy ? "Enviando…" : sent ? "Enviar outra" : "Enviar"}</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 8, paddingBottom: 40 },
    center: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.background,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    hint: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    muted: { color: t.mutedForeground, fontSize: 12 },
    error: { color: t.destructive },
    section: { marginTop: 8, fontWeight: "700" as const, color: t.foreground },
    label: { marginTop: 8, fontSize: 12, color: t.mutedForeground },
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    chip: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    chipOn: {
      borderRadius: 999,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: "center" as const,
      backgroundColor: t.primary,
    },
    chipText: { color: t.foreground, fontSize: 13, fontWeight: "700" as const },
    chipTextOn: { color: t.primaryForeground, fontSize: 13, fontWeight: "700" as const },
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
    multiline: { minHeight: 140, textAlignVertical: "top" as const, paddingTop: 12 },
    primary: {
      marginTop: 12,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    whatsapp: {
      backgroundColor: "#25D36622",
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#25D36666",
      padding: 14,
      gap: 4,
    },
    whatsappText: { color: t.foreground, fontWeight: "800" as const },
  };
}
