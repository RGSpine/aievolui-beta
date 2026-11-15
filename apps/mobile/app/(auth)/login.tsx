import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams, type Href } from "expo-router";
import {
  requestPasswordReset,
  signIn,
  signInWithGoogle,
  signOut,
} from "@/lib/auth";
import { getRememberedEmail, setRememberedEmail } from "@/lib/remember-me";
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

import welcomeBg from "../../assets/welcome-bg.jpg";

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
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    void getRememberedEmail().then((saved) => {
      if (saved) setEmail(saved);
    });
  }, []);

  const isPatient = intent === "patient";
  const title = isPatient ? "Mapa de Saúde" : "Conta profissional";
  const subtitle = isPatient
    ? "Entre com a conta de paciente"
    : "Acesse o consultório AI.Evolui";

  async function finishLogin() {
    if (intent) await setPreferredAudience(intent);
    await setRememberedEmail(rememberMe ? email : null);
    const audience = await resolveAudience(intent);
    if (audience === "patient") {
      router.replace("/(patient)" as Href);
      return;
    }
    try {
      await registerMobileAccessSession();
    } catch (sessionErr) {
      // Não bloquear entrada se o claim de sessão falhar (rede/limite).
      console.warn("[login] access-session:", sessionErr);
    }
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

  async function handleForgot() {
    const target = email.trim();
    if (!target) {
      setError("Informe o e-mail para recuperar a senha.");
      return;
    }
    setError(null);
    try {
      await requestPasswordReset(target);
      Alert.alert(
        "E-mail enviado",
        "Se esta conta existir, enviamos um link para redefinir a senha.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar o e-mail.");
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
    <ImageBackground source={welcomeBg} style={styles.bg} resizeMode="cover">
      <View style={styles.overlay} />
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
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              secureTextEntry={!showPassword}
              autoComplete="password"
              placeholder="Senha"
              placeholderTextColor={styles.placeholderColor.color}
              value={password}
              onChangeText={setPassword}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowPassword((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Ocultar senha" : "Mostrar senha"}
              hitSlop={8}
            >
              <Ionicons
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                size={22}
                color={styles.placeholderColor.color}
              />
            </Pressable>
          </View>

          <View style={styles.inlineRow}>
            <Pressable
              style={styles.rememberRow}
              onPress={() => setRememberMe((v) => !v)}
              accessibilityRole="switch"
              accessibilityState={{ checked: rememberMe }}
            >
              <Switch
                value={rememberMe}
                onValueChange={setRememberMe}
                trackColor={{ true: styles.button.backgroundColor }}
              />
              <Text style={styles.rememberText}>Lembrar meu e-mail</Text>
            </Pressable>
            <Pressable onPress={() => void handleForgot()} hitSlop={8}>
              <Text style={styles.forgot}>Esqueci a senha</Text>
            </Pressable>
          </View>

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

          {isPatient ? (
            <Pressable onPress={() => router.push("/signup" as Href)}>
              <Text style={styles.switchLink}>Criar conta de paciente</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

async function goOtherAudience(audience: AppAudience) {
  await setPreferredAudience(audience);
  router.replace({ pathname: "/login", params: { audience } } as Href);
}

function createStyles(t: MobileTheme) {
  return {
    placeholderColor: { color: t.mutedForeground },
    bg: { flex: 1 as const },
    overlay: {
      ...({ position: "absolute" as const, left: 0, right: 0, top: 0, bottom: 0 }),
      backgroundColor: "rgba(12, 18, 34, 0.72)",
    },
    container: {
      flex: 1,
      justifyContent: "center" as const,
      padding: 24,
    },
    card: {
      gap: 12,
      backgroundColor: t.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: t.border,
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
      backgroundColor: t.background,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 14,
      fontSize: 16,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      borderWidth: 1,
      borderColor: t.border,
    },
    passwordRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      backgroundColor: t.background,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    passwordInput: {
      flex: 1,
      paddingHorizontal: 14,
      paddingVertical: 14,
      fontSize: 16,
      color: t.foreground,
    },
    eyeBtn: {
      paddingHorizontal: 12,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    button: {
      marginTop: 8,
      backgroundColor: t.primary as string,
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
      backgroundColor: t.background,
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
    inlineRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: 8,
      marginTop: 4,
    },
    rememberRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    rememberText: { color: t.mutedForeground, fontSize: 13 },
    forgot: {
      color: t.primary,
      fontSize: 13,
      fontWeight: "600" as const,
      textDecorationLine: "underline" as const,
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
