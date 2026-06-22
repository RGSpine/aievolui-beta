import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { MeProfile } from "@/lib/api-client";

type Props = {
  profile: MeProfile;
};

function formatLimit(used: number, limit: number): string {
  if (!Number.isFinite(limit)) return `${used} (ilimitado)`;
  return `${used}/${limit}`;
}

function formatAudioLimit(minutes: number): string {
  if (!Number.isFinite(minutes)) return "ilimitado";
  if (minutes < 1) return `${Math.round(minutes * 60)} seg`;
  return `${minutes} min`;
}

export function PlanLimitsBanner({ profile }: Props) {
  const { plan, usage, billing } = profile;
  const audioLabel = formatAudioLimit(plan.limits.maxAudioMinutes);
  const evoLabel = formatLimit(usage.evolutionsUsedThisMonth, usage.evolutionsLimit);
  const nearEvolutionLimit =
    Number.isFinite(usage.evolutionsLimit) &&
    usage.evolutionsLimit > 0 &&
    usage.evolutionsUsedThisMonth >= usage.evolutionsLimit - 2;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>
        Plano {plan.effective.toUpperCase()} · Áudio até {audioLabel} · Evoluções {evoLabel}
      </Text>
      {nearEvolutionLimit ? (
        <Text style={styles.warn}>Você está próximo do limite mensal de evoluções.</Text>
      ) : null}
      <Pressable style={styles.link} onPress={() => void Linking.openURL(billing.subscriptionUrl)}>
        <Text style={styles.linkText}>Ver planos e upgrade na web</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#1e293b",
    borderRadius: 10,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: "#334155",
  },
  title: { color: "#cbd5e1", fontSize: 13, fontWeight: "600" },
  warn: { color: "#fcd34d", fontSize: 12 },
  link: { alignSelf: "flex-start" },
  linkText: { color: "#93c5fd", fontSize: 12, fontWeight: "600" },
});
