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
import { Ionicons } from "@expo/vector-icons";
import { AgendaGoogleCalendarPanel } from "@/components/AgendaGoogleCalendarPanel";
import { AgendaIntakePanel } from "@/components/AgendaIntakePanel";
import { AgendaReportsPanel } from "@/components/AgendaReportsPanel";
import { AppointmentFormModal } from "@/components/AppointmentFormModal";
import { TreatmentPlanBatchPanel } from "@/components/TreatmentPlanBatchPanel";
import {
  ApiClientError,
  cancelAppointment,
  fetchAgendaHolidays,
  fetchAgendaPatients,
  fetchAppointments,
  fetchMe,
  updateAppointment,
  type AgendaPatientOption,
  type AppointmentRow,
  type BrazilHolidayRow,
} from "@/lib/api-client";
import {
  buildAgendaFinanceProjection,
  formatBrlFromCents,
} from "@/lib/agenda-finance-projection";
import {
  addDays,
  formatTimeRange,
  formatWeekRangeLabel,
  startOfWeekMonday,
  toIsoDateLocal,
} from "@/lib/agenda-week";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

const WEEKDAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function confirmationBorderColor(status: string | undefined, t: MobileTheme): string {
  if (status === "CONFIRMED") return t.success;
  if (status === "PENDING_CONFIRMATION") return t.warning;
  return t.mutedForeground;
}

export default function AgendaScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [patients, setPatients] = useState<AgendaPatientOption[]>([]);
  const [holidays, setHolidays] = useState<BrazilHolidayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planBlocked, setPlanBlocked] = useState(false);
  const [reportsBlocked, setReportsBlocked] = useState(true);
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);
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

  const financeProjection = useMemo(
    () => buildAgendaFinanceProjection(appointments),
    [appointments],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe();
      setUpgradeUrl(me.billing.subscriptionUrl);
      const effective = me.plan.effective.toUpperCase();
      setReportsBlocked(effective !== "PREMIUM");
      if (me.plan.effective === "BASICO") {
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

  function performCancel(id: string) {
    void cancelAppointment(id)
      .then(() => load())
      .catch((e) =>
        Alert.alert("Erro", e instanceof Error ? e.message : "Falha ao excluir."),
      );
  }

  function handleCancel(id: string) {
    Alert.alert(
      "Excluir marcação",
      "Se ainda não foi realizada, a marcação some da agenda e do sistema. Se já foi realizada, só sai da agenda — sessão e financeiro permanecem.",
      [
        { text: "Não", style: "cancel" },
        {
          text: "Sim",
          style: "destructive",
          onPress: () => performCancel(id),
        },
      ],
    );
  }

  function handleQuickConfirm(appt: AppointmentRow) {
    if (appt.confirmationStatus === "CONFIRMED" || appt.status !== "SCHEDULED") {
      openEdit(appt);
      return;
    }
    Alert.alert(
      "Confirmar consulta",
      `Podemos confirmar ${appt.patientName}?`,
      [
        { text: "Não", style: "cancel", onPress: () => askDeleteAfterDecline(appt) },
        {
          text: "Sim",
          onPress: () => {
            void updateAppointment(appt.id, { confirmationStatus: "CONFIRMED" })
              .then(() => load())
              .catch((e) =>
                Alert.alert("Erro", e instanceof Error ? e.message : "Falha ao confirmar."),
              );
          },
        },
      ],
    );
  }

  function askDeleteAfterDecline(appt: AppointmentRow) {
    Alert.alert("Excluir marcação?", "Deseja excluir esta marcação da agenda?", [
      { text: "Manter pendente", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => performCancel(appt.id),
      },
    ]);
  }

  function formatPrice(cents: number | null | undefined): string | null {
    if (cents == null || !Number.isFinite(cents)) return null;
    return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (planBlocked) {
    return (
      <View style={styles.center}>
        <Text style={styles.blockTitle}>Agenda — plano Profissional ou Premium</Text>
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

      <AgendaGoogleCalendarPanel onSynced={() => void load()} />
      <AgendaIntakePanel onBooked={() => void load()} />
      <TreatmentPlanBatchPanel onGenerated={() => void load()} />
      <AgendaReportsPanel planBlocked={reportsBlocked} upgradeUrl={upgradeUrl} />

      <View style={styles.projBox}>
        <View style={styles.projHeader}>
          <View style={styles.projTitleRow}>
            <Ionicons name="trending-up-outline" size={16} color={theme.primary} />
            <Text style={styles.projTitle}>Projeção da semana</Text>
          </View>
          <Text style={styles.projCount}>
            {appointments.length} {appointments.length === 1 ? "marcação" : "marcações"}
          </Text>
        </View>
        <Text style={styles.projLine}>
          A receber: {formatBrlFromCents(financeProjection.scheduledCashCents)} (
          {financeProjection.scheduledCashCount})
        </Text>
        <Text style={styles.projLine}>
          Realizado: {formatBrlFromCents(financeProjection.completedCashCents)} (
          {financeProjection.completedCashCount})
        </Text>
        {financeProjection.planScheduledCount > 0 ? (
          <Text style={styles.projLine}>
            Tratamento/plano: {financeProjection.planScheduledCount} sessões ·{" "}
            {formatBrlFromCents(financeProjection.planScheduledValueCents)}
          </Text>
        ) : null}
        {financeProjection.pendingConfirmationCount > 0 ? (
          <Text style={styles.projWarn}>
            {financeProjection.pendingConfirmationCount} marcação(ões) pendente(s) de confirmação
          </Text>
        ) : null}
      </View>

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
                          item.patientAgendaColor || confirmationBorderColor(item.confirmationStatus, theme),
                      },
                    ]}
                  >
                    <Pressable
                      style={{ flex: 1 }}
                      onPress={() => openEdit(item)}
                      onLongPress={() => handleQuickConfirm(item)}
                    >
                      <Text style={styles.apptName}>{item.patientName}</Text>
                      <Text style={styles.apptTime}>
                        {formatTimeRange(item.startAt, item.endAt)}
                        {item.confirmationStatus === "CONFIRMED" ? " · ✓" : " · ?"}
                        {formatPrice(item.priceCents) ? ` · ${formatPrice(item.priceCents)}` : ""}
                      </Text>
                      {item.title ? <Text style={styles.apptTitle}>{item.title}</Text> : null}
                      {item.serviceName ? (
                        <Text style={styles.apptTitle}>{item.serviceName}</Text>
                      ) : null}
                    </Pressable>
                    <View style={styles.apptActions}>
                      {item.confirmationStatus !== "CONFIRMED" && item.status === "SCHEDULED" ? (
                        <Pressable onPress={() => handleQuickConfirm(item)}>
                          <Text style={styles.confirm}>Confirmar</Text>
                        </Pressable>
                      ) : null}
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

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background, paddingTop: 8 },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const, padding: 24, gap: 12 },
    weekNav: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      paddingHorizontal: 16,
      gap: 8,
      marginBottom: 4,
    },
    navBtn: {
      width: clinicalCalmTouch.minSizePx,
      height: clinicalCalmTouch.minSizePx,
      borderRadius: 8,
      backgroundColor: t.border,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    navBtnText: { fontSize: 22, color: t.foreground, fontWeight: "700" as const },
    weekLabel: { flex: 1, fontWeight: "700" as const, color: t.foreground, textAlign: "center" as const },
    todayBtn: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: `${t.primary}20`,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    todayBtnText: { color: t.primary, fontWeight: "700" as const, fontSize: 12 },
    projBox: {
      marginHorizontal: 16,
      marginBottom: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
      gap: 2,
    },
    projHeader: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      marginBottom: 6,
    },
    projTitleRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6 },
    projCount: { fontSize: 12, color: t.mutedForeground },
    projTitle: { fontWeight: "700" as const, color: t.foreground },
    projLine: { fontSize: 13, color: t.mutedForeground },
    projWarn: { fontSize: 12, color: t.warning, marginTop: 4 },
    error: { color: t.destructive, paddingHorizontal: 16, marginBottom: 4 },
    weekContent: { padding: 16, gap: 10, paddingBottom: 100 },
    dayCard: {
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      overflow: "hidden" as const,
    },
    dayCardToday: { borderColor: t.primary, borderWidth: 1 },
    dayHeader: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      alignItems: "center" as const,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: t.background,
    },
    dayName: { fontWeight: "700" as const, color: t.foreground },
    holiday: { fontSize: 12, color: t.warning, marginTop: 2 },
    addDay: { fontSize: 22, color: t.primary, fontWeight: "800" as const },
    emptyDay: { padding: 14, color: t.mutedForeground, fontSize: 13 },
    apptRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      padding: 12,
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
      borderLeftWidth: 4,
    },
    apptName: { fontSize: 15, fontWeight: "700" as const, color: t.foreground },
    apptTime: { fontSize: 12, color: t.mutedForeground, marginTop: 2 },
    apptTitle: { fontSize: 12, color: t.mutedForeground, marginTop: 2 },
    apptActions: { alignItems: "flex-end" as const, gap: 6 },
    confirm: { color: t.success, fontWeight: "700" as const, fontSize: 12 },
    evolve: { color: t.primary, fontWeight: "700" as const, fontSize: 12 },
    cancel: { color: t.destructive, fontWeight: "600" as const, fontSize: 12 },
    fab: {
      position: "absolute" as const,
      left: 16,
      right: 16,
      bottom: 16,
      backgroundColor: t.primary,
      borderRadius: 10,
      padding: 16,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    fabText: { color: t.primaryForeground, fontWeight: "700" as const },
    blockTitle: { fontSize: 18, fontWeight: "800" as const, color: t.foreground, textAlign: "center" as const },
    blockText: { color: t.mutedForeground, textAlign: "center" as const },
    linkBtn: {
      backgroundColor: t.primary,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    linkBtnText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
