import { Linking, Pressable, Text, View } from "react-native";
import type { MeProfile } from "@/lib/api-client";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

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
  const styles = useThemedStyles(createStyles);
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

function createStyles(t: MobileTheme) {
  return {
    wrap: {
      backgroundColor: t.card,
      borderRadius: 10,
      padding: 12,
      gap: 6,
      borderWidth: 1,
      borderColor: t.border,
    },
    title: { color: t.foreground, fontSize: 13, fontWeight: "600" as const },
    warn: { color: t.warning, fontSize: 12 },
    link: { alignSelf: "flex-start" as const },
    linkText: { color: t.primary, fontSize: 12, fontWeight: "600" as const },
  };
}
