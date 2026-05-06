"use client";

import { useEffect, useMemo, useState } from "react";
import { DateTime } from "luxon";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { createAppointment, listAppointmentPatients, listAppointmentsInRange } from "@/app/actions/appointment";
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  resolveAppointmentWindow,
} from "@/lib/schedule-temporal-parse";
import { getBrazilNationalHolidayName } from "@/lib/brazil-national-holidays";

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

  const [patientId, setPatientId] = useState("");
  const [title, setTitle] = useState("");
  const [dateValue, setDateValue] = useState(toDateInputValue(DateTime.now().setZone(TZ)));
  const [timeValue, setTimeValue] = useState("09:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [dateExpression, setDateExpression] = useState("");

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
        if (!patientId && patientsRes.data && patientsRes.data.length > 0) {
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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!patientId) {
      toast.error("Selecione um paciente.");
      return;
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
      const result = await createAppointment({
        patientId,
        startAt: startUtc,
        endAt: endUtc,
        title: title.trim() || undefined,
        source: "MANUAL",
        timezoneAtBooking: TZ,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Marcação criada com sucesso.");
      setTitle("");
      setDateExpression("");
      await loadWeekData(weekStart);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Agenda semanal</h1>
            <p className="text-slate-600 dark:text-slate-400">
              Calendário com feriados nacionais (Brasil) e criação manual de marcações.
            </p>
          </div>
          <Badge variant="secondary" className="h-fit">
            {TZ}
          </Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="w-5 h-5" />
                  Semana de {weekStart.toFormat("dd/LL")} a {weekStart.plus({ days: 6 }).toFormat("dd/LL")}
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
                          <p className="font-semibold">{day.toFormat("cccc, dd/LL")}</p>
                          {holidayName && (
                            <Badge variant="outline" className="mt-1 border-amber-500/40 text-amber-600 dark:text-amber-300">
                              {holidayName}
                            </Badge>
                          )}
                        </div>
                        <div className="space-y-2">
                          {dayAppointments.length === 0 ? (
                            <p className="text-sm text-slate-500">Sem marcações.</p>
                          ) : (
                            dayAppointments.map((item) => (
                              <div key={item.id} className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-1.5">
                                <p className="text-sm font-medium">
                                  {formatLocalHour(item.startAt)}–{formatLocalHour(item.endAt)} · {item.patientName}
                                </p>
                                {item.title && <p className="text-xs text-slate-500">{item.title}</p>}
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
                <div className="space-y-2">
                  <Label htmlFor="patient">Paciente</Label>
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
      </div>
    </div>
  );
}

