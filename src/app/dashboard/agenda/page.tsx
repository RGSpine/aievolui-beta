"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { DateTime } from "luxon";
import { CalendarDays, Calendar, ChevronLeft, ChevronRight, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  listAppointmentPatients,
  listAppointmentsInRange,
} from "@/app/actions/appointment";
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  resolveAppointmentWindow,
} from "@/lib/schedule-temporal-parse";
import { getBrazilNationalHolidayName } from "@/lib/brazil-national-holidays";
import { cn } from "@/lib/utils";
import { AgendaEditAppointmentModal } from "@/components/dashboard/AgendaEditAppointmentModal";
import {
  AgendaAppointmentMetaFields,
  parsePriceReaisToCents,
  type AppointmentMetaFormState,
} from "@/components/dashboard/AgendaAppointmentMetaFields";
import {
  AgendaWeekAppointmentCard,
  type AgendaWeekAppointmentItem,
} from "@/components/dashboard/AgendaWeekAppointmentCard";
import { agendaCardActionBtnClass, agendaTopOutlineBtnClass } from "@/components/dashboard/agenda-card-actions";
import { AgendaIntakePanel } from "@/components/dashboard/AgendaIntakePanel";
import { AgendaGoogleCalendarPanel } from "@/components/dashboard/AgendaGoogleCalendarPanel";
import { AgendaTreatmentPlanBatchPanel } from "@/components/dashboard/AgendaTreatmentPlanBatchPanel";
import { AgendaReportsPanel } from "@/components/dashboard/AgendaReportsPanel";
import { AgendaFinanceProjectionSummary } from "@/components/dashboard/AgendaFinanceProjectionSummary";
import {
  AgendaMobileToolSlide,
  AgendaMobileToolsCarousel,
} from "@/components/dashboard/AgendaMobileToolsCarousel";
import { PremiumFeatureTeaserCard } from "@/components/premium/PremiumFeatureTeaserCard";
import { getMyPlanLimits } from "@/app/actions/billing";
import type { PlanType } from "@/lib/plan-limits";
import { maxAudioSecondsFromLimit } from "@/lib/plan-limits";
import { buildAgendaFinanceProjection } from "@/lib/agenda-finance-projection";
import { AppointmentStatus, AppointmentVisitKind } from "@prisma/client";

type PatientOption = { id: string; name: string };
type WeekAppointment = AgendaWeekAppointmentItem & {
  notes: string | null;
  patientServiceSessionId: string | null;
  professionalServiceId: string | null;
};

const DEFAULT_APPOINTMENT_META: AppointmentMetaFormState = {
  visitKind: "UNIQUE_CONSULTATION",
  careSetting: "IN_PERSON_CLINIC",
  notes: "",
  priceReais: "",
  patientServiceSessionId: "",
  professionalServiceId: "",
};

const TZ = DEFAULT_SCHEDULE_TIMEZONE;

/** Cabeçalho da coluna do dia (pt-BR fixo até i18n global). Luxon weekday: 1=seg … 7=dom. */
const WEEKDAY_LABELS_PT_BR = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
] as const;

function formatDayColumnHeader(day: DateTime): string {
  const label = WEEKDAY_LABELS_PT_BR[day.weekday - 1] ?? day.toFormat("cccc");
  return `${label}, ${day.toFormat("dd/LL")}`;
}

/** Botões outline nesta página: em dark o fundo claro herdado do tema deixa texto ilegível — força texto/ícone pretos. */
const agendaOutlineBtnDark = agendaTopOutlineBtnClass;

/** Cards do topo (4 colunas) — altura alinhada com scroll interno */
const agendaTopCardClass =
  "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 h-full flex flex-col min-h-0 max-h-[560px] xl:max-h-[580px]";
const agendaTopCardBodyClass = "flex-1 overflow-y-auto min-h-0";

function toDateInputValue(dt: DateTime): string {
  return dt.toFormat("yyyy-LL-dd");
}

function combineDateTime(dateValue: string, timeValue: string): Date {
  return DateTime.fromFormat(`${dateValue} ${timeValue}`, "yyyy-LL-dd HH:mm", { zone: TZ }).toUTC().toJSDate();
}

function startOfWeekMonday(base: DateTime): DateTime {
  return base.startOf("day").minus({ days: base.weekday - 1 });
}

function formatLocalHour(date: Date): string {
  return DateTime.fromJSDate(date, { zone: "utc" }).setZone(TZ).toFormat("HH:mm");
}

export default function AgendaPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(DateTime.now().setZone(TZ)));
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [appointments, setAppointments] = useState<WeekAppointment[]>([]);

  const [patientPickMode, setPatientPickMode] = useState<"existing" | "new">("existing");
  const [patientId, setPatientId] = useState("");
  const [newPatientName, setNewPatientName] = useState("");
  const [title, setTitle] = useState("");
  const [dateValue, setDateValue] = useState(toDateInputValue(DateTime.now().setZone(TZ)));
  const [timeValue, setTimeValue] = useState("09:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [appointmentMeta, setAppointmentMeta] = useState<AppointmentMetaFormState>(DEFAULT_APPOINTMENT_META);
  const [dateExpression, setDateExpression] = useState("");
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<WeekAppointment | null>(null);
  const [canUseAgendaIntake, setCanUseAgendaIntake] = useState<boolean | null>(null);
  const [canUseAgendaReports, setCanUseAgendaReports] = useState<boolean | null>(null);
  const [canUseAgendaConfirmationColors, setCanUseAgendaConfirmationColors] = useState<boolean | null>(null);
  const [canUseAgendaFinanceProjection, setCanUseAgendaFinanceProjection] = useState<boolean | null>(null);
  const [currentPlan, setCurrentPlan] = useState<PlanType>("FREE");
  const [maxAudioSeconds, setMaxAudioSeconds] = useState(120);
  const weekDateInputRef = useRef<HTMLInputElement>(null);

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
      if (r.plan) setCurrentPlan(r.plan);
      if (r.limits) {
        setMaxAudioSeconds(maxAudioSecondsFromLimit(r.limits.maxAudioMinutes));
      }
    });
  }, []);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => weekStart.plus({ days: idx })),
    [weekStart]
  );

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

  async function loadWeekData(targetWeekStart: DateTime) {
    setLoading(true);
    try {
      const [patientsRes, appointmentsRes] = await Promise.all([
        listAppointmentPatients(),
        listAppointmentsInRange({
          start: targetWeekStart.toUTC().toJSDate(),
          end: targetWeekStart.plus({ days: 7 }).toUTC().toJSDate(),
        }),
      ]);

      if (!patientsRes.success) {
        toast.error(patientsRes.error);
      } else {
        setPatients(patientsRes.data ?? []);
        if (
          patientPickMode === "existing" &&
          !patientId &&
          patientsRes.data &&
          patientsRes.data.length > 0
        ) {
          setPatientId(patientsRes.data[0].id);
        }
      }

      if (!appointmentsRes.success) {
        toast.error(appointmentsRes.error);
      } else {
        setAppointments(appointmentsRes.data ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWeekData(weekStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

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

  function handleJumpToWeekDate(isoDate: string) {
    if (!isoDate) return;
    const picked = DateTime.fromISO(isoDate, { zone: TZ });
    if (!picked.isValid) return;
    setWeekStart(startOfWeekMonday(picked));
  }

  async function handleAppointmentChanged() {
    await loadWeekData(weekStart);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (patientPickMode === "existing") {
      if (!patientId) {
        toast.error("Selecione um paciente.");
        return;
      }
    } else {
      const name = newPatientName.trim();
      if (name.length < 2) {
        toast.error("Informe o nome do novo paciente (mín. 2 caracteres).");
        return;
      }
    }

    const minutes = Number(durationMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      toast.error("Duração inválida.");
      return;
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
        patientServiceSessionId:
          appointmentMeta.visitKind === "TREATMENT_PLAN" && appointmentMeta.patientServiceSessionId
            ? appointmentMeta.patientServiceSessionId
            : null,
        source: "MANUAL" as const,
        timezoneAtBooking: TZ,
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
      };

      if (!res.ok) {
        toast.error(data.error ?? "Falha ao criar marcação.");
        return;
      }

      toast.success(
        data.createdPatient
          ? "Marcação criada. O paciente foi registado na sua lista."
          : "Marcação criada com sucesso.",
      );
      setTitle("");
      setDateExpression("");
      setAppointmentMeta(DEFAULT_APPOINTMENT_META);
      if (patientPickMode === "new") {
        setNewPatientName("");
      }
      await loadWeekData(weekStart);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="mx-auto w-full max-w-[min(100%,90rem)] px-4 py-8 lg:px-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">Agenda Profissional</h1>
        </div>

        <AgendaGoogleCalendarPanel
          outlineBtnClass={agendaOutlineBtnDark}
          onSynced={() => void loadWeekData(weekStart)}
        />

        <AgendaMobileToolsCarousel
          className="mb-6"
          slideLabels={[
            "Nova marcação manual",
            "Projeção financeira",
            "Agendar por áudio ou foto",
            "Relatórios por voz",
            "Gerar horários de pacote",
          ]}
        >
          <AgendaMobileToolSlide>
          <Card className={agendaTopCardClass}>
            <CardHeader className="shrink-0 pb-2">
              <CardTitle className="text-base">Nova marcação manual</CardTitle>
              <CardDescription>Com validação de conflito no servidor</CardDescription>
            </CardHeader>
            <CardContent className={agendaTopCardBodyClass}>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-3">
                  <Label>Paciente</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={patientPickMode === "existing" ? "default" : "outline"}
                      className={cn(
                        patientPickMode === "existing"
                          ? "bg-blue-600 hover:bg-blue-700 text-white justify-center text-center whitespace-normal break-words"
                          : agendaOutlineBtnDark,
                        "!h-auto min-h-9",
                      )}
                      onClick={() => setPatientPickMode("existing")}
                    >
                      Paciente já atendido
                    </Button>
                    <Button
                      type="button"
                      variant={patientPickMode === "new" ? "default" : "outline"}
                      className={cn(
                        patientPickMode === "new"
                          ? "bg-blue-600 hover:bg-blue-700 text-white justify-center text-center whitespace-normal break-words"
                          : agendaOutlineBtnDark,
                        "!h-auto min-h-9",
                      )}
                      onClick={() => setPatientPickMode("new")}
                    >
                      Novo paciente
                    </Button>
                  </div>
                  {patientPickMode === "existing" ? (
                    <select
                      id="patient"
                      value={patientId}
                      onChange={(e) => setPatientId(e.target.value)}
                      className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                    >
                      <option value="">Selecione</option>
                      {patients.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="space-y-1">
                      <Input
                        id="newPatientName"
                        value={newPatientName}
                        onChange={(e) => setNewPatientName(e.target.value)}
                        placeholder="Nome completo para o agendamento"
                        maxLength={200}
                        autoComplete="name"
                      />
                      <p className="text-xs text-slate-500">
                        Será criada uma ficha mínima na sua lista (ainda sem evolução).
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="title">Título (opcional)</Label>
                  <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Acompanhamento específico" />
                </div>

                <AgendaAppointmentMetaFields
                  state={appointmentMeta}
                  onChange={(patch) => setAppointmentMeta((prev) => ({ ...prev, ...patch }))}
                  patientId={patientPickMode === "existing" ? patientId : ""}
                />

                <div className="space-y-2">
                  <Label htmlFor="dateExpression">Expressão temporal (opcional)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="dateExpression"
                      value={dateExpression}
                      onChange={(e) => setDateExpression(e.target.value)}
                      placeholder="ex.: próxima quinta, 30 de abril"
                    />
                    <Button type="button" variant="outline" className={agendaOutlineBtnDark} onClick={handleResolveExpression}>
                      Resolver
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="date">Data</Label>
                    <Input id="date" type="date" value={dateValue} onChange={(e) => setDateValue(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="time">Horário</Label>
                    <Input id="time" type="time" value={timeValue} onChange={(e) => setTimeValue(e.target.value)} />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="duration">Duração (min)</Label>
                  <Input
                    id="duration"
                    type="number"
                    min={15}
                    step={15}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>

                <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    "Criar marcação"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
          </AgendaMobileToolSlide>

          <AgendaMobileToolSlide>
          <Card className={agendaTopCardClass}>
            <CardHeader className="shrink-0 pb-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Wallet className="w-4 h-4 shrink-0" aria-hidden />
                    Projeção financeira
                  </CardTitle>
                  <CardDescription>Consultas e retornos da semana</CardDescription>
                </div>
                <Link
                  href="/dashboard/finances"
                  className="shrink-0 text-xs text-blue-600 hover:underline dark:text-blue-400"
                >
                  Financeiro
                </Link>
              </div>
            </CardHeader>
            <CardContent className={agendaTopCardBodyClass}>
              {canUseAgendaFinanceProjection === null || loading ? (
                <div className="flex items-center justify-center py-6 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
              ) : canUseAgendaFinanceProjection ? (
                <AgendaFinanceProjectionSummary
                  projection={financeProjection}
                  compact
                  embedded
                  hideHeader
                />
              ) : (
                <p className="text-xs text-slate-500">
                  Disponível nos planos Starter e Pro.{" "}
                  <Link href="/dashboard/planos" className="text-blue-600 underline dark:text-blue-400">
                    Ver planos
                  </Link>
                </p>
              )}
            </CardContent>
          </Card>
          </AgendaMobileToolSlide>

          <AgendaMobileToolSlide>
          <PremiumFeatureTeaserCard
            featureId="voice-agenda"
            allowed={canUseAgendaIntake === true}
            className="min-h-0"
          >
            <AgendaIntakePanel
              className={agendaTopCardClass}
              onBooked={() => void loadWeekData(weekStart)}
              currentPlan={currentPlan}
              maxAudioSeconds={maxAudioSeconds}
            />
          </PremiumFeatureTeaserCard>
          </AgendaMobileToolSlide>

          <AgendaMobileToolSlide>
          <PremiumFeatureTeaserCard
            featureId="agenda-reports"
            allowed={canUseAgendaReports === true}
            className="min-h-0"
          >
            <AgendaReportsPanel
              className={agendaTopCardClass}
              outlineBtnClass={agendaOutlineBtnDark}
              currentPlan={currentPlan}
              maxAudioSeconds={maxAudioSeconds}
            />
          </PremiumFeatureTeaserCard>
          </AgendaMobileToolSlide>

          <AgendaMobileToolSlide className="md:hidden">
          <PremiumFeatureTeaserCard
            featureId="voice-agenda"
            allowed={canUseAgendaIntake === true}
          >
            <AgendaTreatmentPlanBatchPanel
              patients={patients}
              timezone={TZ}
              outlineBtnClass={agendaOutlineBtnDark}
              onGenerated={handleAppointmentChanged}
            />
          </PremiumFeatureTeaserCard>
          </AgendaMobileToolSlide>
        </AgendaMobileToolsCarousel>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="flex items-center gap-2 flex-wrap">
                <CalendarDays className="w-5 h-5 shrink-0" />
                <span>
                  Semana de {weekStart.toFormat("dd/LL")} a {weekStart.plus({ days: 6 }).toFormat("dd/LL")}
                </span>
                <div className="relative h-8 w-8 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className={cn("h-8 w-8 pointer-events-none", agendaOutlineBtnDark)}
                    tabIndex={-1}
                    aria-hidden
                  >
                    <Calendar className="h-4 w-4" />
                  </Button>
                  <input
                    ref={weekDateInputRef}
                    type="date"
                    title="Ir para uma data"
                    className={cn(
                      "absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0",
                      "[color-scheme:light] dark:[color-scheme:dark]",
                    )}
                    value={toDateInputValue(weekStart)}
                    onChange={(e) => handleJumpToWeekDate(e.target.value)}
                    onClick={(e) => {
                      const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
                      if (typeof el.showPicker === "function") {
                        try {
                          el.showPicker();
                        } catch {
                          /* fallback: clique nativo */
                        }
                      }
                    }}
                    aria-label="Escolher data para ver a semana"
                  />
                </div>
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className={agendaOutlineBtnDark}
                  onClick={() => setWeekStart((w) => w.minus({ weeks: 1 }))}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={agendaOutlineBtnDark}
                  onClick={() => setWeekStart(startOfWeekMonday(DateTime.now().setZone(TZ)))}
                >
                  Hoje
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={agendaOutlineBtnDark}
                  onClick={() => setWeekStart((w) => w.plus({ weeks: 1 }))}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <CardDescription>Slots ocupados e indicadores de feriado nacional</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-10 flex items-center justify-center text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Carregando agenda...
              </div>
            ) : (
              <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                {weekDays.map((day) => {
                  const iso = day.toISODate()!;
                  const holidayName = getBrazilNationalHolidayName(iso, day.year, TZ);
                  const dayAppointments = appointments.filter((a) => {
                    const localDate = DateTime.fromJSDate(a.startAt, { zone: "utc" }).setZone(TZ).toISODate();
                    return localDate === iso;
                  });
                  const isToday = day.hasSame(DateTime.now().setZone(TZ), "day");
                  return (
                    <div
                      key={iso}
                      className={cn(
                        "min-w-0 rounded-lg border p-2 sm:p-3",
                        isToday
                          ? "border-blue-400/60 bg-blue-50/40 dark:border-blue-500/40 dark:bg-blue-950/20"
                          : "border-slate-200 dark:border-slate-700",
                      )}
                    >
                      <div className="mb-2">
                        <p className="font-semibold text-sm leading-tight">{formatDayColumnHeader(day)}</p>
                        {holidayName && (
                          <Badge variant="outline" className="mt-1 border-green-500/40 text-green-700 dark:text-green-300 text-[10px]">
                            {holidayName}
                          </Badge>
                        )}
                      </div>
                      <div className="min-w-0 space-y-2">
                        {dayAppointments.length === 0 ? (
                          <p className="text-xs text-slate-500">Sem marcações.</p>
                        ) : (
                          dayAppointments.map((item) => (
                            <AgendaWeekAppointmentCard
                              key={item.id}
                              item={item}
                              formatLocalHour={formatLocalHour}
                              canUseConfirmationColors={canUseAgendaConfirmationColors === true}
                              statusUpdatingId={statusUpdatingId}
                              outlineBtnClass={agendaOutlineBtnDark}
                              onEdit={() => setEditingAppointment(item)}
                              onStatusChangeStart={setStatusUpdatingId}
                              onStatusChangeEnd={() => setStatusUpdatingId(null)}
                              onChanged={handleAppointmentChanged}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="mt-6 hidden md:block">
          <PremiumFeatureTeaserCard
            featureId="voice-agenda"
            allowed={canUseAgendaIntake === true}
          >
            <AgendaTreatmentPlanBatchPanel
              patients={patients}
              timezone={TZ}
              outlineBtnClass={agendaOutlineBtnDark}
              onGenerated={handleAppointmentChanged}
            />
          </PremiumFeatureTeaserCard>
        </div>

        <AgendaEditAppointmentModal
          open={editingAppointment !== null}
          appointment={editingAppointment}
          patients={patients}
          outlineBtnClass={agendaOutlineBtnDark}
          onClose={() => setEditingAppointment(null)}
          onSaved={(startAt) => {
            if (startAt) {
              const local = DateTime.fromJSDate(startAt, { zone: "utc" }).setZone(TZ);
              setWeekStart(startOfWeekMonday(local));
            } else {
              void loadWeekData(weekStart);
            }
          }}
        />
      </div>
    </div>
  );
}

