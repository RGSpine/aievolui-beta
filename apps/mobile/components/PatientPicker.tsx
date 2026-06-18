import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { fetchPatients, type PatientSummary } from "@/lib/api-client";

export type SelectedPatient = { id: string; name: string } | null;

type Props = {
  value: SelectedPatient;
  onChange: (patient: SelectedPatient) => void;
  disabled?: boolean;
};

export function PatientPicker({ value, onChange, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void fetchPatients()
      .then(setPatients)
      .finally(() => setLoading(false));
  }, [open]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Paciente (opcional)</Text>
      <Pressable
        style={[styles.trigger, disabled && styles.disabled]}
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
      >
        <Text style={styles.triggerText}>
          {value ? value.name : "Detectar automaticamente pelo áudio"}
        </Text>
      </Pressable>
      {value ? (
        <Pressable onPress={() => onChange(null)} disabled={disabled}>
          <Text style={styles.clear}>Limpar seleção</Text>
        </Pressable>
      ) : null}

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Selecionar paciente</Text>
            {loading ? (
              <ActivityIndicator color="#2563eb" style={{ marginVertical: 24 }} />
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                <Pressable
                  style={styles.option}
                  onPress={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                >
                  <Text style={styles.optionText}>Nenhum — detectar pelo áudio</Text>
                </Pressable>
                {patients.map((p) => (
                  <Pressable
                    key={p.id}
                    style={styles.option}
                    onPress={() => {
                      onChange({ id: p.id, name: p.name });
                      setOpen(false);
                    }}
                  >
                    <Text style={styles.optionText}>{p.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
            <Pressable style={styles.closeBtn} onPress={() => setOpen(false)}>
              <Text style={styles.closeBtnText}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { color: "#cbd5e1", fontWeight: "700", fontSize: 13 },
  trigger: {
    backgroundColor: "#1e293b",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  triggerText: { color: "#f1f5f9", fontSize: 15 },
  clear: { color: "#93c5fd", fontSize: 13 },
  disabled: { opacity: 0.5 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    gap: 8,
  },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: "#0f172a" },
  option: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#e2e8f0" },
  optionText: { fontSize: 16, color: "#0f172a" },
  closeBtn: { marginTop: 8, padding: 14, alignItems: "center" },
  closeBtnText: { color: "#64748b", fontWeight: "600" },
});
