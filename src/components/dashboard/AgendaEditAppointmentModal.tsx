"use client";

import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateAppointment } from "@/app/actions/appointment";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";
import type {
  AppointmentCareSettingValue,
  AppointmentVisitKindValue,
} from "@/lib/appointment-fields-schema";
import { cn } from "@/lib/utils";
import {
  AgendaAppointmentMetaFields,
  formatCentsToPriceReais,
  parsePriceReaisToCents,
  type AppointmentMetaFormState,
} from "@/components/dashboard/AgendaAppointmentMetaFields";

export type AgendaEditAppointmentTarget = {
  id: string;
  patientId: string;
  patientName: string;
  startAt: Date;
  endAt: Date;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  visitKind: AppointmentVisitKindValue;
  careSetting: AppointmentCareSettingValue;
  priceCents: number | null;
  notes: string | null;
  patientServiceSessionId: string | null;
  professionalServiceId: string | null;
  serviceName: string | null;
};

type PatientOption = { id: string; name: string };

type Props = {
  open: boolean;
  appointment: AgendaEditAppointmentTarget | null;
  patients: PatientOption[];
  outlineBtnClass?: string;
  onClose: () => void;
  onSaved: (startAt?: Date) => void;
};

const TZ = DEFAULT_SCHEDULE_TIMEZONE;

const DEFAULT_META: AppointmentMetaFormState = {
  visitKind: "UNIQUE_CONSULTATION",
  careSetting: "IN_PERSON_CLINIC",
  notes: "",
  priceReais: "",
  patientServiceSessionId: "",
  professionalServiceId: "",
};

function toDateInputValue(dt: DateTime): string {
  return dt.toFormat("yyyy-LL-dd");
}

function combineDateTime(dateValue: string, timeValue: string): Date {
  return DateTime.fromFormat(`${dateValue} ${timeValue}`, "yyyy-LL-dd HH:mm", { zone: TZ }).toUTC().toJSDate();
}

export function AgendaEditAppointmentModal({
  open,
  appointment,
  patients,
  outlineBtnClass,
  onClose,
  onSaved,
}: Props) {
  const [saving, setSaving] = useState(false);
  const [linkMode, setLinkMode] = useState<"rename" | "existing">("rename");
  const [patientId, setPatientId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [timeValue, setTimeValue] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [meta, setMeta] = useState<AppointmentMetaFormState>(DEFAULT_META);

  useEffect(() => {
    if (!open || !appointment) return;
    const startLocal = DateTime.fromJSDate(appointment.startAt, { zone: "utc" }).setZone(TZ);
    const endLocal = DateTime.fromJSDate(appointment.endAt, { zone: "utc" }).setZone(TZ);
    const duration = Math.max(15, Math.round(endLocal.diff(startLocal, "minutes").minutes));

    setLinkMode("rename");
    setPatientId(appointment.patientId);
    setPatientName(appointment.patientName);
    setDateValue(toDateInputValue(startLocal));
    setTimeValue(startLocal.toFormat("HH:mm"));
    setDurationMinutes(String(duration));
    setMeta({
      visitKind: appointment.visitKind,
      careSetting: appointment.careSetting,
      notes: appointment.notes ?? "",
      priceReais: formatCentsToPriceReais(appointment.priceCents),
      patientServiceSessionId: appointment.patientServiceSessionId ?? "",
      professionalServiceId: appointment.professionalServiceId ?? "",
    });
  }, [open, appointment]);

  if (!open || !appointment) return null;

  const effectivePatientId = linkMode === "existing" ? patientId : appointment.patientId;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!appointment) return;

    const minutes = Number(durationMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      toast.error("Duração inválida.");
      return;
    }

    const startUtc = combineDateTime(dateValue, timeValue);
    const endUtc = DateTime.fromJSDate(startUtc, { zone: "utc" }).plus({ minutes }).toJSDate();
    const priceCents = parsePriceReaisToCents(meta.priceReais);

    setSaving(true);
    try {
      const result = await updateAppointment({
        appointmentId: appointment.id,
        ...(linkMode === "existing"
          ? { patientId }
          : { patientId: appointment.patientId, newPatientName: patientName.trim() }),
        startAt: startUtc,
        endAt: endUtc,
        timezoneAtBooking: TZ,
        visitKind: meta.visitKind,
        careSetting: meta.careSetting,
        notes: meta.notes.trim() || null,
        priceCents,
        professionalServiceId: meta.professionalServiceId.trim() || null,
        patientServiceSessionId:
          meta.visitKind === "TREATMENT_PLAN" && meta.patientServiceSessionId
            ? meta.patientServiceSessionId
            : null,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Marcação atualizada.");
      onSaved(startUtc);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-appointment-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-appointment-title" className="text-lg font-semibold">
              Editar marcação
            </h2>
            <p className="text-sm text-slate-500">Corrija dados se a IA interpretou mal.</p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="space-y-2">
            <Label>Paciente</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={linkMode === "rename" ? "default" : "outline"}
                size="sm"
                className={cn(
                  linkMode === "rename" ? "bg-blue-600 hover:bg-blue-700 text-white" : outlineBtnClass,
                )}
                onClick={() => setLinkMode("rename")}
              >
                Corrigir nome
              </Button>
              <Button
                type="button"
                variant={linkMode === "existing" ? "default" : "outline"}
                size="sm"
                className={cn(
                  linkMode === "existing" ? "bg-blue-600 hover:bg-blue-700 text-white" : outlineBtnClass,
                )}
                onClick={() => setLinkMode("existing")}
              >
                Outro cadastrado
              </Button>
            </div>
            {linkMode === "rename" ? (
              <Input
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                maxLength={200}
                placeholder="Nome no agendamento"
              />
            ) : (
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <AgendaAppointmentMetaFields
            state={meta}
            onChange={(patch) => setMeta((prev) => ({ ...prev, ...patch }))}
            patientId={effectivePatientId}
            appointmentId={appointment.id}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="edit-date">Data</Label>
              <Input
                id="edit-date"
                type="date"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-time">Horário</Label>
              <Input
                id="edit-time"
                type="time"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-duration">Duração (min)</Label>
            <Input
              id="edit-duration"
              type="number"
              min={15}
              step={15}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" className={cn("flex-1", outlineBtnClass)} onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
              disabled={saving || (linkMode === "rename" && patientName.trim().length < 2)}
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Salvando…
                </>
              ) : (
                "Guardar"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
