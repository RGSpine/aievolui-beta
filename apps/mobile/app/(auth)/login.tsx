import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { signIn, signInWithGoogle, signOut } from "@/lib/auth";
import { registerMobileAccessSession } from "@/lib/access-session";
import {
  resolveAudience,
  setPreferredAudience,
  type AppAudience,
} from "@/lib/audience";
import { assertMobileEnv } from "@/lib/config";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function parseAudience(raw: string | string[] | undefined): AppAudience | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "patient" || v === "professional") return v;
  return null;
}

export default function LoginScreen() {
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ audience?: string }>();
  const intent = parseAudience(params.audience);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const isPatient = intent === "patient";
  const title = isPatient ? "Mapa de Saúde" : "Conta profissional";
  const subtitle = isPatient
    ? "Entre com a conta de paciente"
    : "Acesse o consultório AI.Evolui";

  async function finishLogin() {
    if (intent) await setPreferredAudience(intent);
    const audience = await resolveAudience(intent);
    if (audience === "patient") {
      router.replace("/(patient)" as Href);
      return;
    }
    await registerMobileAccessSession();
    router.replace("/(app)/home" as Href);
  }

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      assertMobileEnv();
      await signIn(email, password);
      await finishLogin();
    } catch (e) {
      await signOut().catch(() => undefined);
      setError(e instanceof Error ? e.message : "Falha no login.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      assertMobileEnv();
      await signInWithGoogle();
      await finishLogin();
    } catch (e) {
      await signOut().catch(() => undefined);
      setError(e instanceof Error ? e.message : "Falha no login Google.");
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.card}>
        <Pressable onPress={() => router.replace("/welcome" as Href)} hitSlop={8}>
          <Text style={styles.back}>← Voltar</Text>
        </Pressable>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>

        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="E-mail"
          placeholderTextColor={styles.placeholderColor.color}
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          secureTextEntry
          autoComplete="password"
          placeholder="Senha"
          placeholderTextColor={styles.placeholderColor.color}
          value={password}
          onChangeText={setPassword}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={[styles.button, (loading || googleLoading) && styles.buttonDisabled]}
          onPress={() => void handleLogin()}
          disabled={loading || googleLoading}
        >
          {loading ? (
            <ActivityIndicator color={styles.buttonText.color} />
          ) : (
            <Text style={styles.buttonText}>Entrar</Text>
          )}
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>ou</Text>
          <View style={styles.dividerLine} />
        </View>

        <Pressable
          style={[styles.googleButton, (loading || googleLoading) && styles.buttonDisabled]}
          onPress={() => void handleGoogle()}
          disabled={loading || googleLoading}
        >
          {googleLoading ? (
            <ActivityIndicator color={styles.googleButtonText.color} />
          ) : (
            <Text style={styles.googleButtonText}>Continuar com Google</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() =>
            void goOtherAudience(isPatient ? "professional" : "patient")
          }
        >
          <Text style={styles.switchLink}>
            {isPatient
              ? "Entrar como profissional"
              : "Entrar no Mapa de Saúde (paciente)"}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

async function goOtherAudience(audience: AppAudience) {
  await setPreferredAudience(audience);
  router.replace({ pathname: "/login", params: { audience } } as Href);
}

function createStyles(t: MobileTheme) {
  return {
    placeholderColor: { color: t.mutedForeground },
    container: {
      flex: 1,
      justifyContent: "center" as const,
      padding: 24,
      backgroundColor: t.background,
    },
    card: {
      gap: 12,
    },
    back: {
      fontSize: 14,
      color: t.mutedForeground,
      marginBottom: 4,
    },
    title: {
      fontSize: 28,
      fontWeight: "700" as const,
      color: t.foreground,
    },
    subtitle: {
      fontSize: 14,
      color: t.mutedForeground,
      marginBottom: 8,
    },
    input: {
      backgroundColor: t.card,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 14,
      fontSize: 16,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      borderWidth: 1,
      borderColor: t.border,
    },
    button: {
      marginTop: 8,
      backgroundColor: t.primary,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    buttonText: {
      color: t.primaryForeground,
      fontSize: 16,
      fontWeight: "600" as const,
    },
    dividerRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 10,
      marginTop: 4,
    },
    dividerLine: { flex: 1, height: 1, backgroundColor: t.border },
    dividerText: { color: t.mutedForeground, fontSize: 12 },
    googleButton: {
      backgroundColor: t.card,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      borderWidth: 1,
      borderColor: t.border,
    },
    googleButtonText: {
      color: t.foreground,
      fontSize: 16,
      fontWeight: "600" as const,
    },
    switchLink: {
      marginTop: 8,
      textAlign: "center" as const,
      color: t.primary,
      fontSize: 14,
      fontWeight: "500" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingTop: 10,
    },
    error: {
      color: t.destructive,
      fontSize: 13,
    },
  };
}
