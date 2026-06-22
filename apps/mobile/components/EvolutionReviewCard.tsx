import { StyleSheet, Text, View } from "react-native";
import type { EvolutionReview } from "@/lib/evolution-review";

type Props = {
  review: EvolutionReview;
  saved?: { isNewPatient: boolean } | null;
};

function Field({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

export function EvolutionReviewCard({ review, saved }: Props) {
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

      <Field label="Paciente" value={review.nome} />
      <Field label="Data" value={review.dataAtendimento} />
      <Field label="Queixa" value={review.queixa} />
      <Field label="Diagnóstico" value={review.diagnostico} />
      <Field label="Conduta" value={review.conduta} />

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

const styles = StyleSheet.create({
  card: { backgroundColor: "#0b1220", borderRadius: 12, padding: 16, gap: 10 },
  title: { color: "#f8fafc", fontSize: 18, fontWeight: "800" },
  hint: { color: "#93c5fd", fontSize: 13 },
  banner: {
    backgroundColor: "#14532d",
    borderRadius: 8,
    padding: 10,
  },
  bannerText: { color: "#bbf7d0", fontWeight: "600" },
  field: { gap: 4 },
  fieldLabel: { color: "#94a3b8", fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  fieldValue: { color: "#e2e8f0", fontSize: 15, lineHeight: 22 },
  bullet: { color: "#cbd5e1", fontSize: 14, lineHeight: 20 },
  transcription: { color: "#94a3b8", fontSize: 13, lineHeight: 20 },
});
