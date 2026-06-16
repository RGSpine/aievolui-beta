"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import { CalendarDays, Calendar, ChevronLeft, ChevronRight, Loader2, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  cancelAppointment,
  listAppointmentPatients,
  listAppointmentsInRange,
  updateAppointment,
} from "@/app/actions/appointment";
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  resolveAppointmentWindow,
} from "@/lib/schedule-temporal-parse";
import { getBrazilNationalHolidayName } from "@/lib/brazil-national-holidays";
import { cn } from "@/lib/utils";
import { AgendaEditAppointmentModal } from "@/components/dashboard/AgendaEditAppointmentModal";
import { AgendaIntakePanel } from "@/components/dashboard/AgendaIntakePanel";
import { AgendaReportsPanel } from "@/components/dashboard/AgendaReportsPanel";
import { PremiumFeatureTeaserCard } from "@/components/premium/PremiumFeatureTeaserCard";
import { getMyPlanLimits } from "@/app/actions/billing";
import type { PlanType } from "@/lib/plan-limits";
import { maxAudioSecondsFromLimit } from "@/lib/plan-limits";

type PatientOption = { id: string; name: string };
type WeekAppointment = {
  id: string;
  patientId: string;
  patientName: string;
  startAt: Date;
  endAt: Date;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  title: string | null;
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
const agendaOutlineBtnDark =
  "dark:border-slate-300 dark:bg-white dark:text-black dark:hover:bg-slate-100 dark:[&_svg]:text-black";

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
  const [dateExpression, setDateExpression] = useState("");
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<WeekAppointment | null>(null);
  const [canUseAgendaIntake, setCanUseAgendaIntake] = useState<boolean | null>(null);
  const [canUseAgendaReports, setCanUseAgendaReports] = useState<boolean | null>(null);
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

  async function handleCancelAppointment(a: WeekAppointment) {
    const label = `${a.patientName} (${formatLocalHour(a.startAt)}–${formatLocalHour(a.endAt)})`;
    if (!window.confirm(`Remover marcação de ${label}?`)) return;

    setStatusUpdatingId(a.id);
    try {
      const result = await cancelAppointment({ appointmentId: a.id });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Marcação removida.");
      await loadWeekData(weekStart);
    } finally {
      setStatusUpdatingId(null);
    }
  }

  async function handleMarkCompleted(a: WeekAppointment) {
    setStatusUpdatingId(a.id);
    try {
      const result = await updateAppointment({
        appointmentId: a.id,
        patientId: a.patientId,
        status: "COMPLETED",
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Marcação concluída (sessões no financeiro atualizadas se houver pacote pendente).");
      await loadWeekData(weekStart);
    } finally {
      setStatusUpdatingId(null);
    }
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

    setSubmitting(true);
    try {
      const payload = {
        ...(patientPickMode === "existing"
          ? { patientId }
          : { newPatientName: newPatientName.trim() }),
        startAt: startUtc.toISOString(),
        endAt: endUtc.toISOString(),
        title: title.trim() || undefined,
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
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">Agenda semanal</h1>
          <p className="mt-2 max-w-3xl text-slate-600 dark:text-slate-400 text-pretty">
            Calendário com feriados nacionais, marcação manual ou por áudio/foto (Starter+),
            relatórios curtos por voz (Pro) e ligação opcional ao Google Agenda.
          </p>
        </div>

        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <PremiumFeatureTeaserCard
            featureId="voice-agenda"
            allowed={canUseAgendaIntake === true}
          >
            <AgendaIntakePanel
              outlineBtnClass={agendaOutlineBtnDark}
              onBooked={() => void loadWeekData(weekStart)}
              currentPlan={currentPlan}
              maxAudioSeconds={maxAudioSeconds}
            />
          </PremiumFeatureTeaserCard>
          <PremiumFeatureTeaserCard
            featureId="agenda-reports"
            allowed={canUseAgendaReports === true}
          >
            <AgendaReportsPanel
              outlineBtnClass={agendaOutlineBtnDark}
              currentPlan={currentPlan}
              maxAudioSeconds={maxAudioSeconds}
            />
          </PremiumFeatureTeaserCard>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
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
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {weekDays.map((day) => {
                    const iso = day.toISODate()!;
                    const holidayName = getBrazilNationalHolidayName(iso, day.year, TZ);
                    const dayAppointments = appointments.filter((a) => {
                      const localDate = DateTime.fromJSDate(a.startAt, { zone: "utc" }).setZone(TZ).toISODate();
                      return localDate === iso;
                    });
                    return (
                      <div key={iso} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                        <div className="mb-2">
                          <p className="font-semibold">{formatDayColumnHeader(day)}</p>
                          {holidayName && (
                            <Badge variant="outline" className="mt-1 border-green-500/40 text-green-700 dark:text-green-300">
                              {holidayName}
                            </Badge>
                          )}
                        </div>
                        <div className="space-y-2">
                          {dayAppointments.length === 0 ? (
                            <p className="text-sm text-slate-500">Sem marcações.</p>
                          ) : (
                            dayAppointments.map((item) => (
                              <div
                                key={item.id}
                                className="relative rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-1.5 pr-14 space-y-1.5"
                              >
                                <div className="absolute top-1 right-1 flex gap-0.5">
                                  {item.status === "SCHEDULED" && (
                                    <button
                                      type="button"
                                      className={cn(
                                        "flex h-6 w-6 items-center justify-center rounded-md",
                                        "text-slate-500 hover:bg-slate-200 hover:text-slate-900",
                                        "dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100",
                                        statusUpdatingId === item.id && "pointer-events-none opacity-50",
                                      )}
                                      aria-label={`Editar marcação de ${item.patientName}`}
                                      disabled={statusUpdatingId === item.id}
                                      onClick={() => setEditingAppointment(item)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className={cn(
                                      "flex h-6 w-6 items-center justify-center rounded-md",
                                      "text-slate-500 hover:bg-slate-200 hover:text-slate-900",
                                      "dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100",
                                      statusUpdatingId === item.id && "pointer-events-none opacity-50",
                                    )}
                                    aria-label={`Remover marcação de ${item.patientName}`}
                                    disabled={statusUpdatingId === item.id}
                                    onClick={() => void handleCancelAppointment(item)}
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden />
                                  </button>
                                </div>
                                <p className="text-sm font-medium pr-1">
                                  {formatLocalHour(item.startAt)}–{formatLocalHour(item.endAt)} · {item.patientName}
                                </p>
                                {item.title && <p className="text-xs text-slate-500">{item.title}</p>}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant={
                                      item.status === "COMPLETED"
                                        ? "default"
                                        : item.status === "CANCELLED"
                                          ? "secondary"
                                          : "outline"
                                    }
                                    className="text-[10px] uppercase tracking-wide"
                                  >
                                    {item.status === "SCHEDULED"
                                      ? "Agendada"
                                      : item.status === "COMPLETED"
                                        ? "Realizada"
                                        : "Cancelada"}
                                  </Badge>
                                  {item.status === "SCHEDULED" && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className={cn(agendaOutlineBtnDark, "h-7 text-xs px-2")}
                                      disabled={statusUpdatingId === item.id}
                                      onClick={() => handleMarkCompleted(item)}
                                    >
                                      {statusUpdatingId === item.id ? (
                                        <>
                                          <Loader2 className="w-3 h-3 animate-spin mr-1" />
                                          …
                                        </>
                                      ) : (
                                        "Marcar realizada"
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </div>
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

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle>Nova marcação manual</CardTitle>
              <CardDescription>Com validação de conflito no servidor</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-3">
                  <Label>Paciente</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={patientPickMode === "existing" ? "default" : "outline"}
                      className={cn(
                        patientPickMode === "existing"
                          ? "bg-blue-600 hover:bg-blue-700 text-white"
                          : agendaOutlineBtnDark,
                        "h-9 text-xs sm:text-sm",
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
                          ? "bg-blue-600 hover:bg-blue-700 text-white"
                          : agendaOutlineBtnDark,
                        "h-9 text-xs sm:text-sm",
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
                  <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Retorno de acompanhamento" />
                </div>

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

