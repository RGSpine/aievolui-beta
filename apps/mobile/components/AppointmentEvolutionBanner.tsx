import { Text, View } from "react-native";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  slotLabel: string;
  patientName: string;
};

export function AppointmentEvolutionBanner({ slotLabel, patientName }: Props) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Evolução da consulta</Text>
      <Text style={styles.text}>{patientName}</Text>
      <Text style={styles.slot}>{slotLabel}</Text>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    wrap: {
      backgroundColor: `${t.primary}20`,
      borderRadius: 10,
      padding: 12,
      gap: 4,
      borderWidth: 1,
      borderColor: t.primary,
    },
    title: {
      color: t.primary,
      fontSize: 12,
      fontWeight: "700" as const,
      textTransform: "uppercase" as const,
    },
    text: { color: t.foreground, fontSize: 16, fontWeight: "700" as const },
    slot: { color: t.mutedForeground, fontSize: 13 },
  };
}
