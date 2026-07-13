"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AgendaAppointmentMetaFields,
  type AppointmentMetaFormState,
} from "@/components/dashboard/AgendaAppointmentMetaFields";
import { cn } from "@/lib/utils";
import { agendaTopOutlineBtnClass } from "@/components/dashboard/agenda-card-actions";

export type PatientOption = { id: string; name: string };

type Props = {
  patients: PatientOption[];
  patientPickMode: "existing" | "new";
  onPatientPickModeChange: (mode: "existing" | "new") => void;
  patientId: string;
  onPatientIdChange: (id: string) => void;
  newPatientName: string;
  onNewPatientNameChange: (name: string) => void;
  title: string;
  onTitleChange: (title: string) => void;
  dateValue: string;
  onDateValueChange: (date: string) => void;
  timeValue: string;
  onTimeValueChange: (time: string) => void;
  durationMinutes: string;
  onDurationMinutesChange: (minutes: string) => void;
  dateExpression: string;
  onDateExpressionChange: (expr: string) => void;
  onResolveExpression: () => void;
  appointmentMeta: AppointmentMetaFormState;
  onAppointmentMetaChange: (patch: Partial<AppointmentMetaFormState>) => void;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  slotHint?: string | null;
};

export function AgendaManualBookingForm({
  patients,
  patientPickMode,
  onPatientPickModeChange,
  patientId,
  onPatientIdChange,
  newPatientName,
  onNewPatientNameChange,
  title,
  onTitleChange,
  dateValue,
  onDateValueChange,
  timeValue,
  onTimeValueChange,
  durationMinutes,
  onDurationMinutesChange,
  dateExpression,
  onDateExpressionChange,
  onResolveExpression,
  appointmentMeta,
  onAppointmentMetaChange,
  submitting,
  onSubmit,
  slotHint,
}: Props) {
  const outlineBtn = agendaTopOutlineBtnClass;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {slotHint ? (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-foreground">
          {slotHint}
        </p>
      ) : null}

      <div className="space-y-3">
        <Label>Paciente ou compromisso</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={patientPickMode === "existing" ? "default" : "outline"}
            className={cn(
              patientPickMode === "existing"
                ? "bg-primary hover:bg-primary/90"
                : outlineBtn,
              "!h-auto min-h-9",
            )}
            onClick={() => onPatientPickModeChange("existing")}
          >
            Paciente já atendido
          </Button>
          <Button
            type="button"
            variant={patientPickMode === "new" ? "default" : "outline"}
            className={cn(
              patientPickMode === "new" ? "bg-primary hover:bg-primary/90" : outlineBtn,
              "!h-auto min-h-9",
            )}
            onClick={() => onPatientPickModeChange("new")}
          >
            Compromisso / nome livre
          </Button>
        </div>
        {patientPickMode === "existing" ? (
          <select
            value={patientId}
            onChange={(e) => onPatientIdChange(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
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
              value={newPatientName}
              onChange={(e) => onNewPatientNameChange(e.target.value)}
              placeholder="Ex.: Reunião, Almoço, João (ainda sem ficha)"
              maxLength={200}
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">
              Só aparece na agenda. Ficha de paciente clínico é criada apenas ao salvar uma evolução.
            </p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="manual-title">Título (opcional)</Label>
        <Input
          id="manual-title"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Acompanhamento específico"
        />
      </div>

      <AgendaAppointmentMetaFields
        state={appointmentMeta}
        onChange={onAppointmentMetaChange}
        patientId={patientPickMode === "existing" ? patientId : ""}
      />

      <div className="space-y-2">
        <Label htmlFor="dateExpression">Expressão temporal (opcional)</Label>
        <div className="flex gap-2">
          <Input
            id="dateExpression"
            value={dateExpression}
            onChange={(e) => onDateExpressionChange(e.target.value)}
            placeholder="ex.: próxima quinta, 30 de abril"
          />
          <Button type="button" variant="outline" className={outlineBtn} onClick={onResolveExpression}>
            Resolver
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="manual-date">Data</Label>
          <Input
            id="manual-date"
            type="date"
            value={dateValue}
            onChange={(e) => onDateValueChange(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="manual-time">Horário</Label>
          <Input
            id="manual-time"
            type="time"
            value={timeValue}
            onChange={(e) => onTimeValueChange(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="manual-duration">Duração (min)</Label>
        <Input
          id="manual-duration"
          type="number"
          min={15}
          step={15}
          value={durationMinutes}
          onChange={(e) => onDurationMinutesChange(e.target.value)}
        />
      </div>

      <Button type="submit" className="w-full bg-primary hover:bg-primary/90" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Salvando...
          </>
        ) : (
          "Criar marcação"
        )}
      </Button>
    </form>
  );
}
