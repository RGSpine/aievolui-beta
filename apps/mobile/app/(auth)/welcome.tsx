import { Pressable, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { setPreferredAudience } from "@/lib/audience";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

/**
 * Gateway de audiência (espelha a home web AudienceGateway):
 * profissional → consultório | paciente → Mapa de Saúde.
 */
export default function WelcomeScreen() {
  const styles = useThemedStyles(createStyles);

  async function go(audience: "professional" | "patient") {
    await setPreferredAudience(audience);
    router.push({ pathname: "/login", params: { audience } } as Href);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>AI.Evolui</Text>
      <Text style={styles.title}>Assistente de saúde para pacientes e profissionais</Text>
      <Text style={styles.lead}>
        Escolha como quer entrar — o mesmo produto da web e do PWA, no telemóvel.
      </Text>

      <Pressable
        style={styles.cardPro}
        onPress={() => void go("professional")}
        accessibilityRole="button"
        accessibilityLabel="Entrar como profissional"
      >
        <Text style={styles.cardEyebrow}>Para profissionais</Text>
        <Text style={styles.cardTitle}>Consultório com IA</Text>
        <Text style={styles.cardBody}>
          Evoluções, agenda, documentos e financeiro — com você validando cada etapa.
        </Text>
        <Text style={styles.cardCta}>Sou profissional →</Text>
      </Pressable>

      <Pressable
        style={styles.cardPatient}
        onPress={() => void go("patient")}
        accessibilityRole="button"
        accessibilityLabel="Entrar como paciente"
      >
        <Text style={styles.cardEyebrowPatient}>Para pacientes</Text>
        <Text style={styles.cardTitle}>Mapa de Saúde</Text>
        <Text style={styles.cardBody}>
          Organize exames, tarefas e consultas com clareza — no seu ritmo.
        </Text>
        <Text style={styles.cardCtaPatient}>Sou paciente →</Text>
      </Pressable>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: {
      flex: 1,
      paddingHorizontal: 24,
      paddingTop: 56,
      paddingBottom: 32,
      backgroundColor: t.background,
      gap: 14,
    },
    brand: {
      fontSize: 28,
      fontWeight: "700" as const,
      color: t.foreground,
      marginBottom: 4,
    },
    title: {
      fontSize: 22,
      fontWeight: "600" as const,
      color: t.foreground,
      lineHeight: 28,
    },
    lead: {
      fontSize: 15,
      color: t.mutedForeground,
      lineHeight: 22,
      marginBottom: 8,
    },
    cardPro: {
      backgroundColor: t.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: t.primary,
      gap: 6,
      minHeight: clinicalCalmTouch.minSizePx * 3,
    },
    cardPatient: {
      backgroundColor: t.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: t.clinical,
      gap: 6,
      minHeight: clinicalCalmTouch.minSizePx * 3,
    },
    cardEyebrow: {
      fontSize: 12,
      fontWeight: "600" as const,
      color: t.primary,
      textTransform: "uppercase" as const,
      letterSpacing: 0.4,
    },
    cardEyebrowPatient: {
      fontSize: 12,
      fontWeight: "600" as const,
      color: t.clinical,
      textTransform: "uppercase" as const,
      letterSpacing: 0.4,
    },
    cardTitle: {
      fontSize: 18,
      fontWeight: "700" as const,
      color: t.foreground,
    },
    cardBody: {
      fontSize: 14,
      color: t.mutedForeground,
      lineHeight: 20,
      marginBottom: 4,
    },
    cardCta: {
      fontSize: 15,
      fontWeight: "600" as const,
      color: t.primary,
      marginTop: 4,
    },
    cardCtaPatient: {
      fontSize: 15,
      fontWeight: "600" as const,
      color: t.clinical,
      marginTop: 4,
    },
  };
}
