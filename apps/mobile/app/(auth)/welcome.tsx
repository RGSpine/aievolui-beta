import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { setPreferredAudience } from "@/lib/audience";
import { clinicalCalmTouch } from "@/lib/design-tokens";

import welcomeBg from "../../assets/welcome-bg.jpg";

/**
 * Gateway de audiência (espelha a home web AudienceGateway):
 * profissional → consultório | paciente → Mapa de Saúde.
 */
export default function WelcomeScreen() {
  async function go(audience: "professional" | "patient") {
    await setPreferredAudience(audience);
    router.push({ pathname: "/login", params: { audience } } as Href);
  }

  return (
    <ImageBackground source={welcomeBg} style={styles.bg} resizeMode="cover">
      <View style={styles.overlay} />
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
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(12, 18, 34, 0.72)",
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 32,
    gap: 14,
  },
  brand: {
    fontSize: 28,
    fontWeight: "700",
    color: "#ffffff",
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    color: "#ffffff",
    lineHeight: 28,
  },
  lead: {
    fontSize: 15,
    color: "rgba(255,255,255,0.85)",
    lineHeight: 22,
    marginBottom: 8,
  },
  cardPro: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#1d6fb8",
    gap: 6,
    minHeight: clinicalCalmTouch.minSizePx * 3,
  },
  cardPatient: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#0d9488",
    gap: 6,
    minHeight: clinicalCalmTouch.minSizePx * 3,
  },
  cardEyebrow: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1d6fb8",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  cardEyebrowPatient: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0d9488",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f172a",
  },
  cardBody: {
    fontSize: 14,
    color: "#64748b",
    lineHeight: 20,
    marginBottom: 4,
  },
  cardCta: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1d6fb8",
    marginTop: 4,
  },
  cardCtaPatient: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0d9488",
    marginTop: 4,
  },
});
