import { useState } from "react";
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
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export type SelectedPatient = { id: string; name: string } | null;

type Props = {
  value: SelectedPatient;
  onChange: (patient: SelectedPatient) => void;
  disabled?: boolean;
};

export function PatientPicker({ value, onChange, disabled }: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [loading, setLoading] = useState(false);

  function openPicker() {
    if (disabled) return;
    setOpen(true);
    setLoading(true);
    void fetchPatients()
      .then(setPatients)
      .finally(() => setLoading(false));
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Paciente (opcional)</Text>
      <Pressable
        style={[styles.trigger, disabled && styles.disabled]}
        onPress={openPicker}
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
              <ActivityIndicator color={theme.primary} style={{ marginVertical: 24 }} />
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

function createStyles(t: MobileTheme) {
  return {
    wrap: { gap: 6 },
    label: { color: t.mutedForeground, fontWeight: "700" as const, fontSize: 13 },
    trigger: {
      backgroundColor: t.background,
      borderRadius: 10,
      padding: 12,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    triggerText: { color: t.foreground, fontSize: 15 },
    clear: { color: t.primary, fontSize: 13 },
    disabled: { opacity: 0.5 },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "flex-end" as const,
    },
    sheet: {
      backgroundColor: t.card,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      padding: 16,
      gap: 8,
    },
    sheetTitle: { fontSize: 18, fontWeight: "800" as const, color: t.foreground },
    option: {
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    optionText: { fontSize: 16, color: t.foreground },
    closeBtn: {
      marginTop: 8,
      padding: 14,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    closeBtnText: { color: t.mutedForeground, fontWeight: "600" as const },
  };
}
