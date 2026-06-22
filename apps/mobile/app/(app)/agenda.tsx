import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import {
  ApiClientError,
  cancelAppointment,
  createAppointment,
  fetchAppointments,
  fetchMe,
  fetchPatients,
  type AppointmentRow,
  type PatientSummary,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";

function startOfWeek(d: Date): Date {
  const x = new Date(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function formatSlot(start: string, end: string): string {
  const s = new Date(start);
  const e = new Date(end);
  const date = s.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
  const t1 = s.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const t2 = e.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${date} · ${t1}–${t2}`;
}

export default function AgendaScreen() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planBlocked, setPlanBlocked] = useState(false);

  const range = useMemo(() => {
    const start = startOfWeek(new Date());
    const end = addDays(start, 7);
    return { start: start.toISOString(), end: end.toISOString() };
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      if (me.plan.effective === "FREE") {
        setPlanBlocked(true);
        setLoading(false);
        return;
      }
      const [appts, pts] = await Promise.all([
        fetchAppointments(range.start, range.end),
        fetchPatients(),
      ]);
      setAppointments(appts);
      setPatients(pts);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar agenda.");
    } finally {
      setLoading(false);
    }
  }, [range.end, range.start]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleQuickCreate() {
    if (patients.length === 0) {
      Alert.alert("Agenda", "Cadastre um paciente antes de marcar consulta.");
      return;
    }
    const patient = patients[0];
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(9, 0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    try {
      await createAppointment({
        patientId: patient.id,
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        title: "Consulta",
      });
      Alert.alert("Agenda", `Marcação criada para ${patient.name}.`);
      void load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Erro ao criar marcação.";
      Alert.alert("Agenda", msg);
    }
  }

  async function handleCancel(id: string) {
    Alert.alert("Cancelar", "Deseja cancelar esta marcação?", [
      { text: "Não", style: "cancel" },
      {
        text: "Sim",
        style: "destructive",
        onPress: () => {
          void cancelAppointment(id)
            .then(() => load())
            .catch((e) =>
              Alert.alert("Erro", e instanceof Error ? e.message : "Falha ao cancelar."),
            );
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (planBlocked) {
    return (
      <View style={styles.center}>
        <Text style={styles.blockTitle}>Agenda — plano STARTER ou PRO</Text>
        <Text style={styles.blockText}>
          Faça upgrade na web para usar a agenda no app mobile.
        </Text>
        <Pressable
          style={styles.linkBtn}
          onPress={() => void Linking.openURL("https://www.aievolui.com.br/dashboard/planos")}
        >
          <Text style={styles.linkBtnText}>Ver planos na web</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>Semana atual</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={appointments}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.empty}>Nenhuma marcação nesta semana.</Text>}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.patientName}</Text>
              <Text style={styles.slot}>{formatSlot(item.startAt, item.endAt)}</Text>
              {item.title ? <Text style={styles.title}>{item.title}</Text> : null}
            </View>
            <Pressable
              style={styles.evolveBtn}
              onPress={() =>
                router.push({
                  pathname: "/evolution",
                  params: {
                    appointmentId: item.id,
                    linkedPatientId: item.patientId,
                    linkedPatientName: item.patientName,
                  },
                } as Href)
              }
            >
              <Text style={styles.evolveBtnText}>Evoluir</Text>
            </Pressable>
            <Pressable onPress={() => void handleCancel(item.id)}>
              <Text style={styles.cancel}>Cancelar</Text>
            </Pressable>
          </View>
        )}
      />
      <Pressable style={styles.fab} onPress={() => void handleQuickCreate()}>
        <Text style={styles.fabText}>Marcação rápida (amanhã 9h)</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc", paddingTop: 8 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  subtitle: { paddingHorizontal: 16, color: "#64748b", fontWeight: "600" },
  error: { color: "#b91c1c", padding: 16 },
  empty: { textAlign: "center", color: "#64748b", marginTop: 48, paddingHorizontal: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e2e8f0",
    gap: 12,
  },
  name: { fontSize: 16, fontWeight: "600", color: "#0f172a" },
  slot: { fontSize: 13, color: "#64748b", marginTop: 2 },
  title: { fontSize: 13, color: "#475569", marginTop: 2 },
  evolveBtn: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  evolveBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  cancel: { color: "#b91c1c", fontWeight: "600", fontSize: 13 },
  fab: {
    margin: 16,
    backgroundColor: "#2563eb",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
  },
  fabText: { color: "#fff", fontWeight: "600" },
  blockTitle: { fontSize: 18, fontWeight: "800", color: "#0f172a", textAlign: "center" },
  blockText: { color: "#64748b", textAlign: "center" },
  linkBtn: { backgroundColor: "#2563eb", paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  linkBtnText: { color: "#fff", fontWeight: "700" },
});
