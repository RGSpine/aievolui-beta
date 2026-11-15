import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { signIn } from "@/lib/auth";
import { setPreferredAudience } from "@/lib/audience";
import { API_BASE_URL } from "@/lib/config";
import { setRememberedEmail } from "@/lib/remember-me";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

import welcomeBg from "../../assets/welcome-bg.jpg";

/**
 * Cadastro de paciente — espelha `/cadastro-paciente` da web:
 * nome, e-mail, senha, telefone e nascimento (opcionais).
 */
export default function SignupScreen() {
  const styles = useThemedStyles(createStyles);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignup() {
    setError(null);
    if (name.trim().length < 2) {
      setError("Informe seu nome.");
      return;
    }
    if (!email.includes("@")) {
      setError("Informe um e-mail válido.");
      return;
    }
    if (password.length < 6) {
      setError("A senha deve ter pelo menos 6 caracteres.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/patient/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          phone: phone.trim() || undefined,
          dateOfBirth: /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth.trim())
            ? dateOfBirth.trim()
            : undefined,
          redirect: "/mapa-saude",
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
        data?: unknown;
      } | null;
      if (!res.ok || !body?.ok) {
        setError(body?.error?.message ?? `Erro HTTP ${res.status}`);
        return;
      }

      // A conta já é criada confirmada; abrimos a sessão como na web.
      await signIn(email.trim().toLowerCase(), password);
      await setPreferredAudience("patient");
      await setRememberedEmail(email);
      Alert.alert("Conta criada", "Bem-vindo ao seu Mapa de Saúde.");
      router.replace("/(patient)" as Href);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível criar a conta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ImageBackground source={welcomeBg} style={styles.bg} resizeMode="cover">
      <View style={styles.overlay} />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Pressable onPress={() => router.replace("/welcome" as Href)} hitSlop={8}>
              <Text style={styles.back}>← Voltar</Text>
            </Pressable>
            <Text style={styles.title}>Criar conta de paciente</Text>
            <Text style={styles.subtitle}>Mapa de Saúde do AI.Evolui</Text>

            <TextInput
              style={styles.input}
              placeholder="Nome completo"
              placeholderTextColor={styles.placeholderColor.color}
              value={name}
              onChangeText={setName}
              autoComplete="name"
            />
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
                autoComplete="new-password"
                placeholder="Senha (mín. 6)"
                placeholderTextColor={styles.placeholderColor.color}
                value={password}
                onChangeText={setPassword}
              />
              <Pressable
                style={styles.eyeBtn}
                onPress={() => setShowPassword((v) => !v)}
                accessibilityLabel={showPassword ? "Ocultar senha" : "Mostrar senha"}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={22}
                  color={styles.placeholderColor.color}
                />
              </Pressable>
            </View>
            <TextInput
              style={styles.input}
              keyboardType="phone-pad"
              placeholder="Telefone (opcional)"
              placeholderTextColor={styles.placeholderColor.color}
              value={phone}
              onChangeText={setPhone}
            />
            <TextInput
              style={styles.input}
              placeholder="Nascimento AAAA-MM-DD (opcional)"
              placeholderTextColor={styles.placeholderColor.color}
              value={dateOfBirth}
              onChangeText={setDateOfBirth}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => void handleSignup()}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={styles.buttonText.color} />
              ) : (
                <Text style={styles.buttonText}>Criar conta</Text>
              )}
            </Pressable>

            <Pressable onPress={() => router.replace("/login?audience=patient" as Href)}>
              <Text style={styles.link}>Já tenho conta — entrar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

function createStyles(t: MobileTheme) {
  return {
    placeholderColor: { color: t.mutedForeground },
    bg: { flex: 1 as const },
    overlay: {
      ...({ position: "absolute" as const, left: 0, right: 0, top: 0, bottom: 0 }),
      backgroundColor: "rgba(12, 18, 34, 0.72)",
    },
    container: { flex: 1, justifyContent: "center" as const },
    scroll: { padding: 24, flexGrow: 1, justifyContent: "center" as const },
    card: {
      gap: 12,
      backgroundColor: t.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: t.border,
    },
    back: { fontSize: 14, color: t.mutedForeground },
    title: { fontSize: 24, fontWeight: "700" as const, color: t.foreground },
    subtitle: { fontSize: 14, color: t.mutedForeground, marginBottom: 4 },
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
    buttonDisabled: { opacity: 0.7 },
    buttonText: { color: t.primaryForeground, fontSize: 16, fontWeight: "600" as const },
    link: {
      textAlign: "center" as const,
      color: t.primary,
      fontSize: 14,
      fontWeight: "500" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingTop: 10,
    },
    error: { color: t.destructive, fontSize: 13 },
  };
}
