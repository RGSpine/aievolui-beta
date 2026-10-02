"use client";

import "temporal-polyfill/global";
import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { DateTime } from "luxon";
import { useSearchParams } from "next/navigation";
// `.../global` instala o Temporal em runtime mas não declara o namespace de tipo,
// por isso importamos o tipo explicitamente aqui.
import type { Temporal } from "temporal-polyfill";
import { Loader2, Percent } from "lucide-react";
import { toast } from "sonner";
import { useDashboardSidebar } from "@/components/dashboard/DashboardSidebarProvider";
import { listAppointmentPatients, listAppointmentsInRange, updateAppointment } from "@/app/actions/appointment";
import { offerAgendaSlotForYield } from "@/app/actions/yield-config";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  resolveAppointmentWindow,
} from "@/lib/schedule-temporal-parse";
import { getMyPlanLimits } from "@/app/actions/billing";
import type { PlanType } from "@/lib/plan-limits";
import { effectivePlanForFeatures, maxAudioSecondsFromLimit } from "@/lib/plan-limits";
import { buildAgendaFinanceProjection } from "@/lib/agenda-finance-projection";
import { AppointmentStatus, AppointmentVisitKind } from "@prisma/client";
import { AgendaEditAppointmentModal } from "@/components/dashboard/AgendaEditAppointmentModal";
import {
  parsePriceReaisToCents,
  type AppointmentMetaFormState,
} from "@/components/dashboard/AgendaAppointmentMetaFields";
import type {
  AgendaCalendarAppointment,
  ScheduleXDateRange,
} from "@/lib/agenda/schedule-x-mappers";
import { agendaTopOutlineBtnClass } from "@/components/dashboard/agenda-card-actions";
import { ClinicalCalmModal } from "@/components/ui/ClinicalCalmModal";
import { AgendaCalendarProvider } from "@/components/dashboard/agenda/AgendaCalendarContext";
import { AgendaScheduleXView } from "@/components/dashboard/agenda/AgendaScheduleXView";
import { formatSlotHint, snapTimeValue } from "@/lib/agenda/agenda-time-edit";
import { AgendaManualBookingForm } from "@/components/dashboard/agenda/AgendaManualBookingForm";
import type { AgendaRecurrenceFormState } from "@/components/dashboard/agenda/AgendaRecurrenceFields";
import {
  AGENDA_MODAL_Z_INDEX_CLASS,
  AgendaToolsMobileFab,
  AgendaToolsShell,
} from "@/components/dashboard/agenda/AgendaToolsToolbar";
import {
  FinanceSpaceSwitcher,
  type SpaceViewValue,
} from "@/components/dashboard/finances/FinanceSpaceSwitcher";

type WeekAppointment = AgendaCalendarAppointment;

const DEFAULT_APPOINTMENT_META: AppointmentMetaFormState = {
  visitKind: "UNIQUE_CONSULTATION",
  careSetting: "IN_PERSON_CLINIC",
  notes: "",
  priceReais: "",
  patientServiceSessionId: "",
  professionalServiceId: "",
  serviceSpaceId: "",
};

const DEFAULT_RECURRENCE: AgendaRecurrenceFormState = {
  enabled: false,
  sessionCount: "10",
  weekdays: [DateTime.now().setZone(DEFAULT_SCHEDULE_TIMEZONE).weekday],
};

const TZ = DEFAULT_SCHEDULE_TIMEZONE;

function toDateInputValue(dt: DateTime): string {
  return dt.toFormat("yyyy-LL-dd");
}

function combineDateTime(dateValue: string, timeValue: string): Date {
  return DateTime.fromFormat(`${dateValue} ${timeValue}`, "yyyy-LL-dd HH:mm", { zone: TZ })
    .toUTC()
    .toJSDate();
}

function startOfWeekMonday(base: DateTime): DateTime {
  return base.startOf("day").minus({ days: base.weekday - 1 });
}

function rangeStartToDateTime(range: ScheduleXDateRange): DateTime {
  const start = range.start;
  if ("hour" in start) {
    const z = start as Temporal.ZonedDateTime;
    return DateTime.fromObject(
      { year: z.year, month: z.month, day: z.day, hour: z.hour, minute: z.minute },
      { zone: TZ },
    );
  }
  const p = start as Temporal.PlainDate;
  return DateTime.fromObject({ year: p.year, month: p.month, day: p.day }, { zone: TZ });
}

function rangeEndToDate(range: ScheduleXDateRange): Date {
  const end = range.end;
  if ("hour" in end) {
    const z = end as Temporal.ZonedDateTime;
    return DateTime.fromObject(
      { year: z.year, month: z.month, day: z.day, hour: z.hour, minute: z.minute },
      { zone: TZ },
    )
      .toUTC()
      .toJSDate();
  }
  const p = end as Temporal.PlainDate;
  return DateTime.fromObject({ year: p.year, month: p.month, day: p.day }, { zone: TZ })
    .plus({ days: 1 })
    .toUTC()
    .toJSDate();
}

export default function AgendaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <AgendaPageContent />
    </Suspense>
  );
}

function AgendaPageContent() {
  const searchParams = useSearchParams();
  const { setPinned } = useDashboardSidebar();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(DateTime.now().setZone(TZ)));
  const [rangeEnd, setRangeEnd] = useState<Date>(() =>
    startOfWeekMonday(DateTime.now().setZone(TZ)).plus({ days: 7 }).toUTC().toJSDate(),
  );
  const [patients, setPatients] = useState<{ id: string; name: string }[]>([]);
  const [appointments, setAppointments] = useState<WeekAppointment[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [slotHint, setSlotHint] = useState<string | null>(null);
  const [patientPickMode, setPatientPickMode] = useState<"existing" | "new">("existing");
  const [patientId, setPatientId] = useState("");
  const [newPatientName, setNewPatientName] = useState("");
  const [title, setTitle] = useState("");
  const [dateValue, setDateValue] = useState(toDateInputValue(DateTime.now().setZone(TZ)));
  const [timeValue, setTimeValue] = useState("09:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [appointmentMeta, setAppointmentMeta] = useState<AppointmentMetaFormState>(DEFAULT_APPOINTMENT_META);
  const [recurrence, setRecurrence] = useState<AgendaRecurrenceFormState>(DEFAULT_RECURRENCE);
  const [dateExpression, setDateExpression] = useState("");
  const [editingAppointment, setEditingAppointment] = useState<WeekAppointment | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const deepLinkAppointmentHandled = useRef<string | null>(null);

  const [canUseAgendaIntake, setCanUseAgendaIntake] = useState<boolean | null>(null);
  const [canUseAgendaReports, setCanUseAgendaReports] = useState<boolean | null>(null);
  const [canUseAgendaConfirmationColors, setCanUseAgendaConfirmationColors] = useState<boolean | null>(null);
  const [canUseAgendaFinanceProjection, setCanUseAgendaFinanceProjection] = useState<boolean | null>(null);
  const [canUseYieldManagement, setCanUseYieldManagement] = useState(false);
  const [offeringYield, setOfferingYield] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<PlanType>("BASICO");
  const [maxAudioSeconds, setMaxAudioSeconds] = useState(120);
  /** Visão por Espaço de Serviços (Consultório/Clínica). */
  const [spaceView, setSpaceView] = useState<SpaceViewValue>("all");

  const handleSpaceViewChange = useCallback((view: SpaceViewValue) => {
    setSpaceView(view);
    // Prefill nova marcação com o espaço filtrado (MEMBER e ADMIN).
    if (view !== "all") {
      setAppointmentMeta((prev) =>
        prev.serviceSpaceId === view ? prev : { ...prev, serviceSpaceId: view },
      );
    }
  }, []);

  // Menu lateral fixo na agenda — evita modo overlay que esconde a navegação.
  useEffect(() => {
    setPinned(true);
  }, [setPinned]);

  // Deep link do sino: /dashboard/agenda?date=YYYY-MM-DD&appointment=id
  useEffect(() => {
    const dateRaw = searchParams.get("date")?.trim();
    if (!dateRaw) return;
    const dt = DateTime.fromISO(dateRaw, { zone: TZ });
    if (!dt.isValid) return;
    const monday = startOfWeekMonday(dt);
    setWeekStart((prev) => (prev.hasSame(monday, "day") ? prev : monday));
    setRangeEnd(monday.plus({ days: 7 }).toUTC().toJSDate());
    setDateValue(toDateInputValue(dt));
  }, [searchParams]);

  useEffect(() => {
    const appointmentId = searchParams.get("appointment")?.trim();
    if (!appointmentId || loading) return;
    if (deepLinkAppointmentHandled.current === appointmentId) return;
    const item = appointments.find((a) => a.id === appointmentId);
    if (!item) return;
    deepLinkAppointmentHandled.current = appointmentId;
    setEditingAppointment(item);
  }, [searchParams, appointments, loading]);

  useEffect(() => {
    void getMyPlanLimits().then((r) => {
      if (!r.success) {
        setCanUseAgendaIntake(false);
        setCanUseAgendaReports(false);
        return;
      }
      setCanUseAgendaIntake(r.canUseAgendaIntake === true);
      setCanUseAgendaReports(r.canUseAgendaReports === true);
      setCanUseAgendaConfirmationColors(r.canUseAgendaConfirmationColors === true);
      setCanUseAgendaFinanceProjection(r.canUseAgendaFinanceProjection === true);
      setCanUseYieldManagement(r.canUseYieldManagement === true);
      if (r.plan) setCurrentPlan(effectivePlanForFeatures(r.plan, false));
      if (r.limits) setMaxAudioSeconds(maxAudioSecondsFromLimit(r.limits.maxAudioMinutes));
    });
  }, []);

  const financeProjection = useMemo(
    () =>
      buildAgendaFinanceProjection(
        appointments.map((a) => ({
          startAt: a.startAt,
          status: a.status as AppointmentStatus,
          visitKind: a.visitKind as AppointmentVisitKind,
          priceCents: a.priceCents,
          confirmationStatus: a.confirmationStatus,
        })),
        weekStart,
        TZ,
      ),
    [appointments, weekStart],
  );

  const loadRangeData = useCallback(async (start: DateTime, end: Date) => {
    setLoading(true);
    try {
      const [patientsRes, appointmentsRes] = await Promise.all([
        listAppointmentPatients(),
        listAppointmentsInRange({
          start: start.toUTC().toJSDate(),
          end,
          ...(spaceView !== "all" ? { serviceSpaceId: spaceView } : {}),
        }),
      ]);

      if (!patientsRes.success) toast.error(patientsRes.error);
      else {
        const sorted = [...(patientsRes.data ?? [])].sort((a, b) =>
          a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }),
        );
        setPatients(sorted);
      }

      if (!appointmentsRes.success) toast.error(appointmentsRes.error);
      else setAppointments((appointmentsRes.data ?? []) as WeekAppointment[]);
    } finally {
      setLoading(false);
    }
  }, [spaceView]);

  useEffect(() => {
    void loadRangeData(weekStart, rangeEnd);
  }, [weekStart, rangeEnd, loadRangeData]);

  const handleRangeUpdate = useCallback((range: ScheduleXDateRange) => {
    const start = rangeStartToDateTime(range);
    const monday = startOfWeekMonday(start);
    const nextEnd = rangeEndToDate(range);
    // Evita ping-pong range→load→range quando o Schedule-X reemite a mesma janela.
    setWeekStart((prev) => (prev.hasSame(monday, "day") ? prev : monday));
    setRangeEnd((prev) => (prev.getTime() === nextEnd.getTime() ? prev : nextEnd));
  }, []);

  const openCreateModal = useCallback((slot?: { dateValue: string; timeValue: string }) => {
    if (slot) {
      const snappedTime = snapTimeValue(slot.timeValue, 5);
      setDateValue(slot.dateValue);
      setTimeValue(snappedTime);
      const slotDt = DateTime.fromFormat(
        `${slot.dateValue} ${snappedTime}`,
        "yyyy-LL-dd HH:mm",
        { zone: TZ },
      );
      setSlotHint(formatSlotHint(slot.dateValue, snappedTime, TZ));
      if (slotDt.isValid) {
        setRecurrence((prev) => ({ ...prev, weekdays: [slotDt.weekday] }));
      }
    } else {
      setSlotHint(null);
      setRecurrence(DEFAULT_RECURRENCE);
    }
    setPatientPickMode("existing");
    setPatientId("");
    setNewPatientName("");
    setAppointmentMeta({
      ...DEFAULT_APPOINTMENT_META,
      ...(spaceView !== "all" ? { serviceSpaceId: spaceView } : {}),
    });
    setCreateOpen(true);
  }, [spaceView]);

  const appointmentsRef = useRef(appointments);
  appointmentsRef.current = appointments;

  const handleSlotClick = useCallback(
    (slot: { dateValue: string; timeValue: string }) => {
      openCreateModal(slot);
    },
    [openCreateModal],
  );

  const handleEventClick = useCallback((id: string) => {
    const item = appointmentsRef.current.find((a) => a.id === id);
    if (item) setEditingAppointment(item);
  }, []);

  const handleEventTimeChange = useCallback(
    async (change: { appointmentId: string; startAt: Date; endAt: Date }) => {
      const item = appointmentsRef.current.find((a) => a.id === change.appointmentId);
      if (!item) return false;
      if (item.status === "CANCELLED" || item.status === "NO_SHOW") {
        toast.error("Não é possível remarcar uma marcação cancelada ou com falta.");
        return false;
      }

      const result = await updateAppointment({
        appointmentId: change.appointmentId,
        patientId: item.patientId,
        startAt: change.startAt,
        endAt: change.endAt,
        timezoneAtBooking: TZ,
      });

      if (!result.success) {
        toast.error(result.error);
        return false;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === change.appointmentId
            ? { ...a, startAt: change.startAt, endAt: change.endAt }
            : a,
        ),
      );
      if (editingAppointment?.id === change.appointmentId) {
        setEditingAppointment((prev) =>
          prev ? { ...prev, startAt: change.startAt, endAt: change.endAt } : prev,
        );
      }
      toast.success("Horário atualizado.");
      return true;
    },
    [editingAppointment?.id],
  );

  const reloadCurrentRange = useCallback(() => {
    void loadRangeData(weekStart, rangeEnd);
  }, [loadRangeData, weekStart, rangeEnd]);

  const handleOfferYield = useCallback(async () => {
    setOfferingYield(true);
    try {
      const startAt = combineDateTime(dateValue, timeValue);
      const minutes = Math.max(15, Number(durationMinutes) || 60);
      const endAt = new Date(startAt.getTime() + minutes * 60_000);
      const result = await offerAgendaSlotForYield({ startAt, endAt });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        "Horário ofertado no marketplace com desconto. Pacientes próximos já podem vê-lo.",
      );
      setCreateOpen(false);
      setSlotHint(null);
    } finally {
      setOfferingYield(false);
    }
  }, [dateValue, timeValue, durationMinutes]);

  function handleResolveExpression() {
    const text = dateExpression.trim();
    if (!text) return;
    const resolved = resolveAppointmentWindow(text, new Date(), TZ);
    if (!resolved.ok) {
      toast.error(resolved.message);
      return;
    }
    const localDay = DateTime.fromJSDate(resolved.startUtc, { zone: "utc" }).setZone(TZ);
    setDateValue(toDateInputValue(localDay));
    toast.success(`Expressão resolvida para ${localDay.toFormat("dd/LL/yyyy")}.`);
  }

  const handleAppointmentChanged = useCallback(async () => {
    await loadRangeData(weekStart, rangeEnd);
  }, [loadRangeData, weekStart, rangeEnd]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (patientPickMode === "existing") {
      if (!patientId) {
        toast.error("Selecione um paciente.");
        return;
      }
    } else if (newPatientName.trim().length < 2) {
      toast.error("Informe o nome do novo paciente (mín. 2 caracteres).");
      return;
    }

    const minutes = Number(durationMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      toast.error("Duração inválida.");
      return;
    }

    if (recurrence.enabled) {
      const count = Number(recurrence.sessionCount);
      if (!Number.isFinite(count) || count < 2) {
        toast.error("Informe pelo menos 2 sessões para a série.");
        return;
      }
      if (recurrence.weekdays.length === 0) {
        toast.error("Selecione pelo menos um dia da semana.");
        return;
      }
    }

    const startUtc = combineDateTime(dateValue, timeValue);
    const endUtc = DateTime.fromJSDate(startUtc, { zone: "utc" }).plus({ minutes }).toJSDate();
    const priceCents = parsePriceReaisToCents(appointmentMeta.priceReais);

    setSubmitting(true);
    try {
      const payload = {
        ...(patientPickMode === "existing"
          ? { patientId }
          : { newPatientName: newPatientName.trim() }),
        startAt: startUtc.toISOString(),
        endAt: endUtc.toISOString(),
        title: title.trim() || undefined,
        visitKind: appointmentMeta.visitKind,
        careSetting: appointmentMeta.careSetting,
        notes: appointmentMeta.notes.trim() || null,
        priceCents,
        professionalServiceId: appointmentMeta.professionalServiceId.trim() || null,
        serviceSpaceId: appointmentMeta.serviceSpaceId.trim() || null,
        patientServiceSessionId:
          appointmentMeta.visitKind === "TREATMENT_PLAN" && appointmentMeta.patientServiceSessionId
            ? appointmentMeta.patientServiceSessionId
            : null,
        source: "MANUAL" as const,
        timezoneAtBooking: TZ,
        ...(recurrence.enabled
          ? {
              recurrenceSessionCount: Number(recurrence.sessionCount),
              recurrenceWeekdays: recurrence.weekdays,
            }
          : {}),
      };

      const res = await fetch("/api/agenda/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        createdPatient?: boolean;
        createdCount?: number;
      };

      if (!res.ok) {
        toast.error(data.error ?? "Falha ao criar marcação.");
        return;
      }

      if (data.createdCount && data.createdCount > 1) {
        toast.success(
          data.createdPatient
            ? `Série criada (${data.createdCount} sessões). Compromisso na agenda (sem ficha clínica).`
            : `Série criada com sucesso (${data.createdCount} sessões).`,
        );
      } else {
        toast.success(
          data.createdPatient
            ? "Marcação criada. Compromisso na agenda (sem ficha clínica)."
            : "Marcação criada com sucesso.",
        );
      }
      setTitle("");
      setDateExpression("");
      setAppointmentMeta(DEFAULT_APPOINTMENT_META);
      setRecurrence(DEFAULT_RECURRENCE);
      if (patientPickMode === "new") setNewPatientName("");
      setCreateOpen(false);
      setSlotHint(null);
      await loadRangeData(weekStart, rangeEnd);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem-env(safe-area-inset-top,0px))] min-h-0 flex-col overflow-hidden bg-background lg:h-[calc(100dvh-4rem)]">
      <AgendaToolsShell
        outlineBtnClass={agendaTopOutlineBtnClass}
        onGoogleSynced={reloadCurrentRange}
        onBooked={reloadCurrentRange}
        onBatchGenerated={handleAppointmentChanged}
        onNewManual={openCreateModal}
        patients={patients}
        timezone={TZ}
        currentPlan={currentPlan}
        maxAudioSeconds={maxAudioSeconds}
        canUseAgendaIntake={canUseAgendaIntake}
        canUseAgendaReports={canUseAgendaReports}
        canUseAgendaFinanceProjection={canUseAgendaFinanceProjection}
        financeProjection={financeProjection}
        financeLoading={loading}
        weekStartIso={weekStart.toISODate()}
      >
      <AgendaCalendarProvider
        appointments={appointments}
        canUseConfirmationColors={canUseAgendaConfirmationColors === true}
      >
        <div className="flex h-full min-h-0 flex-1 flex-col px-2 py-2 lg:px-4 lg:py-3">
          <FinanceSpaceSwitcher
            className="mb-2 shrink-0"
            storageKey="aievolui_agenda_space_view"
            label="Subespaço"
            onChange={handleSpaceViewChange}
          />
          <div className="relative flex min-h-0 flex-1 flex-col">
              {/* Overlay — NÃO desmontar AgendaScheduleXView no loading (recria calendário). */}
              {loading ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl border border-border bg-card/80 backdrop-blur-sm">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">Carregando agenda...</span>
                </div>
              ) : null}

              <AgendaScheduleXView
                appointments={appointments}
                timeZone={TZ}
                onSlotClick={handleSlotClick}
                onEventClick={handleEventClick}
                onEventTimeChange={handleEventTimeChange}
                onRangeUpdate={handleRangeUpdate}
              />

              <AgendaToolsMobileFab />
          </div>
        </div>

        <ClinicalCalmModal
          open={createOpen}
          onClose={() => {
            setCreateOpen(false);
            setSlotHint(null);
          }}
          className="max-h-[90vh] max-w-lg overflow-y-auto"
          align="bottom"
          ariaLabel="Nova marcação"
          zIndexClass={AGENDA_MODAL_Z_INDEX_CLASS}
        >
          <h2 className="mb-4 text-lg font-semibold">Nova marcação</h2>
          {canUseYieldManagement && slotHint ? (
            <div className="mb-4 rounded-lg border border-success/30 bg-success/5 p-3">
              <p className="text-sm text-foreground">
                Prefere ofertar este horário vago no marketplace com desconto
                de ociosidade?
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-2 min-h-[2.75rem] w-full border-success/40 text-success hover:bg-success/10"
                disabled={offeringYield || submitting}
                onClick={() => void handleOfferYield()}
              >
                {offeringYield ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Percent className="h-4 w-4" aria-hidden />
                )}
                Ofertar com desconto
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">
                Ou preencha o paciente abaixo para marcar atendimento interno.
              </p>
            </div>
          ) : null}
          <AgendaManualBookingForm
            patients={patients}
            patientPickMode={patientPickMode}
            onPatientPickModeChange={setPatientPickMode}
            patientId={patientId}
            onPatientIdChange={setPatientId}
            newPatientName={newPatientName}
            onNewPatientNameChange={setNewPatientName}
            title={title}
            onTitleChange={setTitle}
            dateValue={dateValue}
            onDateValueChange={setDateValue}
            timeValue={timeValue}
            onTimeValueChange={setTimeValue}
            durationMinutes={durationMinutes}
            onDurationMinutesChange={setDurationMinutes}
            dateExpression={dateExpression}
            onDateExpressionChange={setDateExpression}
            onResolveExpression={handleResolveExpression}
            appointmentMeta={appointmentMeta}
            onAppointmentMetaChange={(patch) => setAppointmentMeta((prev) => ({ ...prev, ...patch }))}
            recurrence={recurrence}
            onRecurrenceChange={(patch) => setRecurrence((prev) => ({ ...prev, ...patch }))}
            submitting={submitting}
            onSubmit={(e) => void handleCreate(e)}
            slotHint={slotHint}
          />
        </ClinicalCalmModal>

        <AgendaEditAppointmentModal
          open={editingAppointment !== null}
          appointment={editingAppointment}
          patients={patients}
          outlineBtnClass={agendaTopOutlineBtnClass}
          canUseConfirmationColors={canUseAgendaConfirmationColors === true}
          statusUpdatingId={statusUpdatingId}
          onStatusChangeStart={setStatusUpdatingId}
          onStatusChangeEnd={() => setStatusUpdatingId(null)}
          onChanged={handleAppointmentChanged}
          onClose={() => setEditingAppointment(null)}
          onSaved={(startAt) => {
            if (startAt) {
              const local = DateTime.fromJSDate(startAt, { zone: "utc" }).setZone(TZ);
              setWeekStart(startOfWeekMonday(local));
            } else {
              void loadRangeData(weekStart, rangeEnd);
            }
          }}
        />
      </AgendaCalendarProvider>
      </AgendaToolsShell>
    </div>
  );
}
