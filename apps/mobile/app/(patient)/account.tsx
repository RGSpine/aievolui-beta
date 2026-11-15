import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { signOut } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function PatientAccountScreen() {
  const styles = useThemedStyles(createStyles);
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await signOut();
    } finally {
      router.replace("/login");
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Sua conta</Text>
      <Text style={styles.body}>
        O Mapa de Saúde guarda consultas, relatos e o assistente neste aparelho só enquanto a sessão
        estiver aberta. Os dados ficam na sua conta, não numa cópia offline.
      </Text>
      <Pressable style={styles.button} disabled={busy} onPress={() => void logout()}>
        <Text style={styles.buttonText}>{busy ? "Saindo…" : "Sair"}</Text>
      </Pressable>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background, padding: 20, gap: 16 },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    body: { fontSize: 15, lineHeight: 22, color: t.mutedForeground },
    button: {
      backgroundColor: t.destructive,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    buttonText: { color: "#ffffff", fontWeight: "700" as const },
  };
}
