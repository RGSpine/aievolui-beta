import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  ApiClientError,
  createAppointment,
  updateAppointment,
  type AgendaPatientOption,
  type AppointmentRow,
  type SuggestedSlotRow,
} from "@/lib/api-client";
import { parseTimeOnDate, suggestedSlotsFromError, toIsoDateLocal } from "@/lib/agenda-week";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  visible: boolean;
  mode: "create" | "edit";
  appointment: AppointmentRow | null;
  patients: AgendaPatientOption[];
  defaultDate?: string;
  onClose: () => void;
  onSaved: () => void;
};

function isoToTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function AppointmentFormModal({
  visible,
  mode,
  appointment,
  patients,
  defaultDate,
  onClose,
  onSaved,
}: Props) {
  const styles = useThemedStyles(createStyles);
  const [patientId, setPatientId] = useState("");
  const [newPatientName, setNewPatientName] = useState("");
  const [useNewPatient, setUseNewPatient] = useState(false);
  const [dateIso, setDateIso] = useState(defaultDate ?? toIsoDateLocal(new Date()));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [title, setTitle] = useState("");
  const [priceReais, setPriceReais] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmationStatus, setConfirmationStatus] = useState("PENDING_CONFIRMATION");
  const [status, setStatus] = useState("SCHEDULED");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (mode === "edit" && appointment) {
      setPatientId(appointment.patientId);
      setUseNewPatient(false);
      setNewPatientName("");
      setDateIso(toIsoDateLocal(new Date(appointment.startAt)));
      setStartTime(isoToTime(appointment.startAt));
      setEndTime(isoToTime(appointment.endAt));
      setTitle(appointment.title ?? "");
      setPriceReais(
        appointment.priceCents != null
          ? (appointment.priceCents / 100).toFixed(2).replace(".", ",")
          : "",
      );
      setNotes(appointment.notes ?? "");
      setConfirmationStatus(appointment.confirmationStatus ?? "PENDING_CONFIRMATION");
      setStatus(appointment.status);
    } else {
      setPatientId(patients[0]?.id ?? "");
      setUseNewPatient(false);
      setNewPatientName("");
      setDateIso(defaultDate ?? toIsoDateLocal(new Date()));
      setStartTime("09:00");
      setEndTime("10:00");
      setTitle("Consulta");
      setPriceReais("");
      setNotes("");
      setConfirmationStatus("PENDING_CONFIRMATION");
      setStatus("SCHEDULED");
    }
  }, [visible, mode, appointment, patients, defaultDate]);

  function applySuggestedSlot(slot: SuggestedSlotRow) {
    const start = new Date(slot.startAt);
    setDateIso(toIsoDateLocal(start));
    setStartTime(isoToTime(slot.startAt));
    setEndTime(isoToTime(slot.endAt));
  }

  function showConflictAlert(message: string, slots: SuggestedSlotRow[]) {
    if (slots.length === 0) {
      Alert.alert("Conflito de horário", message);
      return;
    }
    Alert.alert(
      "Conflito de horário",
      `${message}\n\nHorários sugeridos:`,
      [
        ...slots.map((slot) => ({
          text: slot.label,
          onPress: () => applySuggestedSlot(slot),
        })),
        { text: "Fechar", style: "cancel" as const },
      ],
    );
  }

  async function handleSave() {
    const start = parseTimeOnDate(dateIso, startTime);
    const end = parseTimeOnDate(dateIso, endTime);
    if (!start || !end || end <= start) {
      Alert.alert("Agenda", "Informe horários válidos (início antes do fim).");
      return;
    }
    if (!useNewPatient && !patientId) {
      Alert.alert("Agenda", "Selecione um paciente ou informe um nome novo.");
      return;
    }
    if (useNewPatient && newPatientName.trim().length < 2) {
      Alert.alert("Agenda", "Nome do novo paciente muito curto.");
      return;
    }

    const priceDigits = priceReais.replace(/\./g, "").replace(",", ".").trim();
    let priceCents: number | null | undefined;
    if (priceDigits === "") {
      priceCents = mode === "edit" ? null : undefined;
    } else {
      const reais = Number.parseFloat(priceDigits);
      if (!Number.isFinite(reais) || reais < 0) {
        Alert.alert("Agenda", "Informe um valor válido em reais.");
        return;
      }
      priceCents = Math.round(reais * 100);
    }

    setSaving(true);
    try {
      if (mode === "edit" && appointment) {
        await updateAppointment(appointment.id, {
          ...(useNewPatient
            ? { newPatientName: newPatientName.trim() }
            : { patientId }),
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          title: title.trim() || null,
          status,
          confirmationStatus,
          priceCents: priceCents ?? null,
          notes: notes.trim() || null,
        });
      } else {
        await createAppointment({
          ...(useNewPatient
            ? { newPatientName: newPatientName.trim() }
            : { patientId }),
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          title: title.trim() || undefined,
          confirmationStatus,
          ...(priceCents != null ? { priceCents } : {}),
          notes: notes.trim() || null,
        });
      }
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "SCHEDULE_CONFLICT") {
        const slots = suggestedSlotsFromError(e);
        showConflictAlert(e.message, slots);
      } else {
        Alert.alert("Agenda", e instanceof ApiClientError ? e.message : "Erro ao salvar.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>
            {mode === "edit" ? "Editar marcação" : "Nova marcação"}
          </Text>
          <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 10 }}>
            <Pressable
              style={styles.toggle}
              onPress={() => setUseNewPatient((v) => !v)}
            >
              <Text style={styles.toggleText}>
                {useNewPatient ? "Usar paciente existente" : "Cadastrar paciente novo"}
              </Text>
            </Pressable>

            {useNewPatient ? (
              <TextInput
                style={styles.input}
                placeholder="Nome do paciente"
                value={newPatientName}
                onChangeText={setNewPatientName}
              />
            ) : (
              <View style={styles.chips}>
                {patients.map((p) => (
                  <Pressable
                    key={p.id}
                    style={[styles.chip, patientId === p.id && styles.chipActive]}
                    onPress={() => setPatientId(p.id)}
                  >
                    <Text style={[styles.chipText, patientId === p.id && styles.chipTextActive]}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            <TextInput
              style={styles.input}
              placeholder="Data (AAAA-MM-DD)"
              value={dateIso}
              onChangeText={setDateIso}
            />
            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Início (HH:MM)"
                value={startTime}
                onChangeText={setStartTime}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Fim (HH:MM)"
                value={endTime}
                onChangeText={setEndTime}
              />
            </View>
            <TextInput
              style={styles.input}
              placeholder="Título (opcional)"
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Valor (R$, opcional)"
              value={priceReais}
              onChangeText={setPriceReais}
              keyboardType="decimal-pad"
            />
            <TextInput
              style={styles.input}
              placeholder="Notas (opcional)"
              value={notes}
              onChangeText={setNotes}
            />

            <Text style={styles.label}>Confirmação</Text>
            <View style={styles.row}>
              {(["PENDING_CONFIRMATION", "CONFIRMED"] as const).map((key) => (
                <Pressable
                  key={key}
                  style={[styles.chip, confirmationStatus === key && styles.chipActive]}
                  onPress={() => setConfirmationStatus(key)}
                >
                  <Text
                    style={[styles.chipText, confirmationStatus === key && styles.chipTextActive]}
                  >
                    {key === "CONFIRMED" ? "Confirmado" : "Pendente"}
                  </Text>
                </Pressable>
              ))}
            </View>

            {mode === "edit" ? (
              <>
                <Text style={styles.label}>Status</Text>
                <View style={styles.chips}>
                  {(["SCHEDULED", "COMPLETED", "CANCELLED"] as const).map((key) => (
                    <Pressable
                      key={key}
                      style={[styles.chip, status === key && styles.chipActive]}
                      onPress={() => setStatus(key)}
                    >
                      <Text style={[styles.chipText, status === key && styles.chipTextActive]}>
                        {key === "SCHEDULED"
                          ? "Agendado"
                          : key === "COMPLETED"
                            ? "Realizado"
                            : "Cancelado"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable style={styles.cancelBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </Pressable>
            <Pressable style={styles.saveBtn} onPress={() => void handleSave()} disabled={saving}>
              {saving ? (
                <ActivityIndicator color={styles.saveBtnText.color} />
              ) : (
                <Text style={styles.saveBtnText}>Salvar</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(t: MobileTheme) {
  return {
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" as const },
    sheet: {
      backgroundColor: t.card,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      padding: 16,
      gap: 12,
    },
    title: { fontSize: 18, fontWeight: "800" as const, color: t.foreground },
    label: { fontSize: 13, fontWeight: "700" as const, color: t.mutedForeground },
    input: {
      backgroundColor: t.background,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      fontSize: 15,
      color: t.foreground,
    },
    row: { flexDirection: "row" as const, gap: 8 },
    chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: t.border,
    },
    chipActive: { backgroundColor: t.primary },
    chipText: { color: t.foreground, fontSize: 13, fontWeight: "600" as const },
    chipTextActive: { color: t.primaryForeground },
    toggle: { paddingVertical: 6 },
    toggleText: { color: t.primary, fontWeight: "700" as const, fontSize: 13 },
    footer: { flexDirection: "row" as const, gap: 10 },
    cancelBtn: {
      flex: 1,
      padding: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    cancelBtnText: { color: t.mutedForeground, fontWeight: "700" as const },
    saveBtn: {
      flex: 1,
      padding: 14,
      borderRadius: 10,
      backgroundColor: t.primary,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    saveBtnText: { color: t.primaryForeground, fontWeight: "800" as const },
  };
}
