import { StyleSheet, Text, View } from "react-native";

type Props = {
  slotLabel: string;
  patientName: string;
};

export function AppointmentEvolutionBanner({ slotLabel, patientName }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Evolução da consulta</Text>
      <Text style={styles.text}>{patientName}</Text>
      <Text style={styles.slot}>{slotLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#172554",
    borderRadius: 10,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: "#1d4ed8",
  },
  title: { color: "#93c5fd", fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  text: { color: "#f8fafc", fontSize: 16, fontWeight: "700" },
  slot: { color: "#bfdbfe", fontSize: 13 },
});
