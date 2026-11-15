import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  ApiClientError,
  fetchGoogleCalendarStatus,
  postGoogleCalendarAction,
  type GoogleCalendarStatus,
} from "@/lib/api-client";
import { appOrigin } from "@/lib/config";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  onSynced?: () => void;
};

export function AgendaGoogleCalendarPanel({ onSynced }: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [status, setStatus] = useState<GoogleCalendarStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [manualEmail, setManualEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setStatus(await fetchGoogleCalendarStatus());
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) throw e;
      setError(e instanceof Error ? e.message : "Erro Google Agenda.");
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: "import" | "sync" | "disconnect") {
    setBusy(true);
    try {
      const result = await postGoogleCalendarAction(
        action === "disconnect"
          ? { action: "disconnect" }
          : action === "import"
            ? { action: "import" }
            : { action: "sync" },
      );
      if (action === "disconnect") {
        Alert.alert("Google Agenda", "Desligado.");
      } else if ("imported" in result) {
        Alert.alert(
          "Google Agenda",
          `Importadas ${result.imported ?? 0} · atualizadas ${result.updated ?? 0}` +
            ("pushed" in result ? ` · enviadas ${result.pushed ?? 0}` : ""),
        );
        onSynced?.();
      }
      await load();
    } catch (e) {
      Alert.alert("Google Agenda", e instanceof Error ? e.message : "Falha.");
    } finally {
      setBusy(false);
    }
  }

  async function requestManual() {
    const email = manualEmail.trim();
    if (!email.includes("@")) {
      Alert.alert("Google Agenda", "Informe o e-mail Google.");
      return;
    }
    setBusy(true);
    try {
      const result = await postGoogleCalendarAction({
        action: "request_manual",
        googleEmail: email,
      });
      Alert.alert("Google Agenda", result.message ?? "Pedido enviado.");
      await load();
    } catch (e) {
      Alert.alert("Google Agenda", e instanceof Error ? e.message : "Falha.");
    } finally {
      setBusy(false);
    }
  }

  function openConnectWeb() {
    const url = `${appOrigin()}${status?.connectWebUrlHint ?? "/dashboard/agenda"}`;
    void Linking.openURL(url);
  }

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  if (!status || !status.oauthConfigured) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Google Agenda</Text>
        <Text style={styles.muted}>
          {error ?? status?.message ?? "Integração não configurada no servidor."}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Google Agenda</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.muted}>
        {status.connected
          ? `Ligado${status.hasCalendarScope ? "" : " (sem âmbito de calendário)"}` +
            (status.lastSyncedAt
              ? ` · sync ${new Date(status.lastSyncedAt).toLocaleString("pt-BR")}`
              : "")
          : status.message ?? "Não ligado."}
      </Text>
      {status.needsReconnect ? (
        <Text style={styles.warn}>É preciso voltar a ligar na web.</Text>
      ) : null}

      {!status.connected || status.needsReconnect ? (
        <Pressable style={styles.secondary} onPress={openConnectWeb}>
          <Text style={styles.secondaryText}>Ligar no site 🌐</Text>
        </Pressable>
      ) : null}

      {status.connected && status.integrationEnabled ? (
        <View style={styles.row}>
          <Pressable
            style={styles.secondary}
            disabled={busy}
            onPress={() => void run("import")}
          >
            <Text style={styles.secondaryText}>Importar</Text>
          </Pressable>
          <Pressable style={styles.primary} disabled={busy} onPress={() => void run("sync")}>
            <Text style={styles.primaryText}>{busy ? "…" : "Sincronizar"}</Text>
          </Pressable>
          <Pressable
            style={styles.secondary}
            disabled={busy}
            onPress={() => void run("disconnect")}
          >
            <Text style={styles.secondaryText}>Desligar</Text>
          </Pressable>
        </View>
      ) : null}

      {status.manualSyncEligible && !status.connected ? (
        <View style={styles.manual}>
          <Text style={styles.muted}>
            {status.manualSyncPending
              ? `Pedido pendente${status.manualSyncEmail ? ` (${status.manualSyncEmail})` : ""}.`
              : "Pedido de sync manual (período de testes):"}
          </Text>
          {!status.manualSyncPending ? (
            <>
              <TextInput
                style={styles.input}
                value={manualEmail}
                onChangeText={setManualEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="seu@gmail.com"
                placeholderTextColor={theme.mutedForeground}
              />
              <Pressable style={styles.secondary} disabled={busy} onPress={() => void requestManual()}>
                <Text style={styles.secondaryText}>Pedir sync manual</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    card: {
      marginTop: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 8,
    },
    title: { fontWeight: "700" as const, color: t.foreground, fontSize: 15 },
    muted: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    warn: { color: t.warning, fontSize: 12 },
    error: { color: t.destructive, fontSize: 13 },
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    primary: {
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      alignItems: "center" as const,
      justifyContent: "center" as const,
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
      backgroundColor: t.background,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const, fontSize: 13 },
    manual: { gap: 8, marginTop: 4 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      color: t.foreground,
      backgroundColor: t.background,
    },
  };
}
