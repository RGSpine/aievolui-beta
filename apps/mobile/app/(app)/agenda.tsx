import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { AgendaIntakePanel } from "@/components/AgendaIntakePanel";
import { AppointmentFormModal } from "@/components/AppointmentFormModal";
import {
  ApiClientError,
  cancelAppointment,
  fetchAgendaHolidays,
  fetchAgendaPatients,
  fetchAppointments,
  fetchMe,
  type AgendaPatientOption,
  type AppointmentRow,
  type BrazilHolidayRow,
} from "@/lib/api-client";
import {
  addDays,
  formatTimeRange,
  formatWeekRangeLabel,
  startOfWeekMonday,
  toIsoDateLocal,
} from "@/lib/agenda-week";
import { getAccessToken } from "@/lib/auth";

const WEEKDAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function confirmationBorderColor(status?: string): string {
  if (status === "CONFIRMED") return "#16a34a";
  if (status === "PENDING_CONFIRMATION") return "#eab308";
  return "#94a3b8";
}

export default function AgendaScreen() {
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [patients, setPatients] = useState<AgendaPatientOption[]>([]);
  const [holidays, setHolidays] = useState<BrazilHolidayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planBlocked, setPlanBlocked] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<AppointmentRow | null>(null);
  const [createDate, setCreateDate] = useState<string | undefined>();

  const range = useMemo(() => {
    const start = weekStart;
    const end = addDays(start, 7);
    return { start: start.toISOString(), end: end.toISOString() };
  }, [weekStart]);

  const holidayByDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidays) map.set(h.date, h.name);
    return map;
  }, [holidays]);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const appointmentsByDay = useMemo(() => {
    const map = new Map<string, AppointmentRow[]>();
    for (const day of days) {
      map.set(toIsoDateLocal(day), []);
    }
    for (const appt of appointments) {
      const key = toIsoDateLocal(new Date(appt.startAt));
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(appt);
    }
    for (const [, list] of map) {
      list.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    }
    return map;
  }, [appointments, days]);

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
      const year = weekStart.getFullYear();
      const [appts, pts, hols] = await Promise.all([
        fetchAppointments(range.start, range.end),
        fetchAgendaPatients(),
        fetchAgendaHolidays(year),
      ]);
      setAppointments(appts);
      setPatients(pts);
      setHolidays(hols);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar agenda.");
    } finally {
      setLoading(false);
    }
  }, [range.end, range.start, weekStart]);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate(isoDate?: string) {
    setFormMode("create");
    setEditing(null);
    setCreateDate(isoDate);
    setFormOpen(true);
  }

  function openEdit(appt: AppointmentRow) {
    setFormMode("edit");
    setEditing(appt);
    setCreateDate(undefined);
    setFormOpen(true);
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
      <View style={styles.weekNav}>
        <Pressable
          style={styles.navBtn}
          onPress={() => setWeekStart((w) => addDays(w, -7))}
        >
          <Text style={styles.navBtnText}>‹</Text>
        </Pressable>
        <Text style={styles.weekLabel}>{formatWeekRangeLabel(weekStart)}</Text>
        <Pressable
          style={styles.navBtn}
          onPress={() => setWeekStart((w) => addDays(w, 7))}
        >
          <Text style={styles.navBtnText}>›</Text>
        </Pressable>
        <Pressable style={styles.todayBtn} onPress={() => setWeekStart(startOfWeekMonday(new Date()))}>
          <Text style={styles.todayBtnText}>Hoje</Text>
        </Pressable>
      </View>

      <AgendaIntakePanel onBooked={() => void load()} />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <ScrollView contentContainerStyle={styles.weekContent}>
        {days.map((day, idx) => {
          const iso = toIsoDateLocal(day);
          const holiday = holidayByDate.get(iso);
          const dayAppts = appointmentsByDay.get(iso) ?? [];
          const isToday = iso === toIsoDateLocal(new Date());

          return (
            <View key={iso} style={[styles.dayCard, isToday && styles.dayCardToday]}>
              <Pressable style={styles.dayHeader} onPress={() => openCreate(iso)}>
                <View>
                  <Text style={styles.dayName}>
                    {WEEKDAY_SHORT[idx]} · {day.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                  </Text>
                  {holiday ? <Text style={styles.holiday}>{holiday}</Text> : null}
                </View>
                <Text style={styles.addDay}>+</Text>
              </Pressable>

              {dayAppts.length === 0 ? (
                <Text style={styles.emptyDay}>Sem marcações</Text>
              ) : (
                dayAppts.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.apptRow,
                      {
                        borderLeftColor:
                          item.patientAgendaColor || confirmationBorderColor(item.confirmationStatus),
                      },
                    ]}
                  >
                    <Pressable style={{ flex: 1 }} onPress={() => openEdit(item)}>
                      <Text style={styles.apptName}>{item.patientName}</Text>
                      <Text style={styles.apptTime}>
                        {formatTimeRange(item.startAt, item.endAt)}
                        {item.confirmationStatus === "CONFIRMED" ? " · ✓" : " · ?"}
                      </Text>
                      {item.title ? <Text style={styles.apptTitle}>{item.title}</Text> : null}
                    </Pressable>
                    <View style={styles.apptActions}>
                      <Pressable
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
                        <Text style={styles.evolve}>Evoluir</Text>
                      </Pressable>
                      <Pressable onPress={() => void handleCancel(item.id)}>
                        <Text style={styles.cancel}>Cancelar</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>
          );
        })}
      </ScrollView>

      <Pressable style={styles.fab} onPress={() => openCreate()}>
        <Text style={styles.fabText}>Nova marcação</Text>
      </Pressable>

      <AppointmentFormModal
        visible={formOpen}
        mode={formMode}
        appointment={editing}
        patients={patients}
        defaultDate={createDate}
        onClose={() => setFormOpen(false)}
        onSaved={() => void load()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc", paddingTop: 8 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  weekNav: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 4,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  navBtnText: { fontSize: 22, color: "#334155", fontWeight: "700" },
  weekLabel: { flex: 1, fontWeight: "700", color: "#0f172a", textAlign: "center" },
  todayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#dbeafe",
  },
  todayBtnText: { color: "#1d4ed8", fontWeight: "700", fontSize: 12 },
  error: { color: "#b91c1c", paddingHorizontal: 16, marginBottom: 4 },
  weekContent: { padding: 16, gap: 10, paddingBottom: 100 },
  dayCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  dayCardToday: { borderColor: "#2563eb", borderWidth: 1 },
  dayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#f1f5f9",
  },
  dayName: { fontWeight: "700", color: "#0f172a" },
  holiday: { fontSize: 12, color: "#b45309", marginTop: 2 },
  addDay: { fontSize: 22, color: "#2563eb", fontWeight: "800" },
  emptyDay: { padding: 14, color: "#94a3b8", fontSize: 13 },
  apptRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#f1f5f9",
    borderLeftWidth: 4,
  },
  apptName: { fontSize: 15, fontWeight: "700", color: "#0f172a" },
  apptTime: { fontSize: 12, color: "#64748b", marginTop: 2 },
  apptTitle: { fontSize: 12, color: "#475569", marginTop: 2 },
  apptActions: { alignItems: "flex-end", gap: 6 },
  evolve: { color: "#2563eb", fontWeight: "700", fontSize: 12 },
  cancel: { color: "#b91c1c", fontWeight: "600", fontSize: 12 },
  fab: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: "#2563eb",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
  },
  fabText: { color: "#fff", fontWeight: "700" },
  blockTitle: { fontSize: 18, fontWeight: "800", color: "#0f172a", textAlign: "center" },
  blockText: { color: "#64748b", textAlign: "center" },
  linkBtn: { backgroundColor: "#2563eb", paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  linkBtnText: { color: "#fff", fontWeight: "700" },
});
