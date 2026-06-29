import { Text, View } from "react-native";
import type { EvolutionReview } from "@/lib/evolution-review";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  review: EvolutionReview;
  saved?: { isNewPatient: boolean } | null;
};

type ThemedStyles = ReturnType<typeof createStyles>;

function Field({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ThemedStyles;
}) {
  if (!value) return null;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

export function EvolutionReviewCard({ review, saved }: Props) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Revisão da evolução</Text>

      {saved ? (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            {saved.isNewPatient
              ? `Paciente "${review.nome}" cadastrado e evolução salva.`
              : `Evolução salva para ${review.nome}.`}
          </Text>
        </View>
      ) : null}

      {review.patientMessage ? (
        <Text style={styles.hint}>{review.patientMessage}</Text>
      ) : null}

      <Field label="Paciente" value={review.nome} styles={styles} />
      <Field label="Data" value={review.dataAtendimento} styles={styles} />
      <Field label="Queixa" value={review.queixa} styles={styles} />
      <Field label="Diagnóstico" value={review.diagnostico} styles={styles} />
      <Field label="Conduta" value={review.conduta} styles={styles} />

      {review.professionalActionLabels.length > 0 ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Pontos de ação</Text>
          {review.professionalActionLabels.map((item) => (
            <Text key={item} style={styles.bullet}>
              • {item}
            </Text>
          ))}
        </View>
      ) : null}

      {review.patientHandoutBullets.length > 0 || review.patientHandoutSummary ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Orientações ao paciente</Text>
          {review.patientHandoutSummary ? (
            <Text style={styles.fieldValue}>{review.patientHandoutSummary}</Text>
          ) : null}
          {review.patientHandoutBullets.map((b) => (
            <Text key={b} style={styles.bullet}>
              • {b}
            </Text>
          ))}
        </View>
      ) : null}

      {review.examsAnalysis ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Exames complementares</Text>
          <Text style={styles.fieldValue}>{review.examsAnalysis}</Text>
        </View>
      ) : null}

      {review.transcription ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Transcrição</Text>
          <Text style={styles.transcription}>{review.transcription}</Text>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    card: { backgroundColor: t.card, borderRadius: 12, padding: 16, gap: 10 },
    title: { color: t.foreground, fontSize: 18, fontWeight: "800" as const },
    hint: { color: t.primary, fontSize: 13 },
    banner: {
      backgroundColor: `${t.success}30`,
      borderRadius: 8,
      padding: 10,
    },
    bannerText: { color: t.success, fontWeight: "600" as const },
    field: { gap: 4 },
    fieldLabel: {
      color: t.mutedForeground,
      fontSize: 12,
      fontWeight: "700" as const,
      textTransform: "uppercase" as const,
    },
    fieldValue: { color: t.foreground, fontSize: 15, lineHeight: 22 },
    bullet: { color: t.foreground, fontSize: 14, lineHeight: 20 },
    transcription: { color: t.mutedForeground, fontSize: 13, lineHeight: 20 },
  };
}
