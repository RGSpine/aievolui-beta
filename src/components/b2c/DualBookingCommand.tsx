"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  bookDualFromPatientConversation,
  bookDualFromProfessionalConversation,
  setDualBookingFromPatient,
  setDualBookingFromProfessional,
} from "@/app/actions/showcase-dual-booking";

export type DualBookingView = {
  id: string;
  startAt: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
};

const STATUS_LABEL = {
  PENDING: "Aguardando confirmação",
  CONFIRMED: "Confirmada",
  CANCELLED: "Desmarcada",
} as const;

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export function DualBookingCommand({
  mode,
  profileId,
  patientId,
  bookings,
  onChanged,
}: {
  mode: "patient" | "professional";
  profileId?: string;
  patientId?: string;
  bookings: DualBookingView[];
  onChanged: () => void;
}) {
  const [startAt, setStartAt] = useState("");
  const [pending, startTransition] = useTransition();

  function book() {
    const slot = startAt.slice(0, 16);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(slot)) {
      toast.error("Informe dia e horário.");
      return;
    }
    startTransition(async () => {
      const result =
        mode === "patient"
          ? await bookDualFromPatientConversation({
              profileId: profileId ?? "",
              startAt: slot,
            })
          : await bookDualFromProfessionalConversation({
              patientId: patientId ?? "",
              startAt: slot,
            });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setStartAt("");
      toast.success("Consulta marcada nas duas agendas.");
      onChanged();
    });
  }

  function update(bookingId: string, action: "confirm" | "cancel") {
    startTransition(async () => {
      const result =
        mode === "patient"
          ? await setDualBookingFromPatient({ bookingId, action })
          : await setDualBookingFromProfessional({ bookingId, action });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        action === "cancel"
          ? "Consulta desmarcada nas duas agendas."
          : "Consulta confirmada nas duas agendas.",
      );
      onChanged();
    });
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3">
      <p className="flex items-center gap-2 text-sm font-medium text-foreground">
        <CalendarClock className="h-4 w-4 text-primary" aria-hidden />
        Marcar nas duas agendas
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        A consulta entra na agenda do profissional e na agenda do paciente. Confirmar ou desmarcar de um lado vale para o outro.
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          type="datetime-local"
          value={startAt}
          onChange={(event) => setStartAt(event.target.value)}
          className="min-h-11 flex-1 rounded-md border border-input bg-background px-3 text-sm"
          aria-label="Dia e horário da consulta"
        />
        <button
          type="button"
          disabled={pending}
          onClick={book}
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          Marcar
        </button>
      </div>
      {bookings.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {bookings.map((booking) => (
            <li
              key={booking.id}
              className="rounded-lg border border-border bg-background px-3 py-2"
            >
              <p className="text-sm font-medium text-foreground">
                {formatWhen(booking.startAt)}
              </p>
              <p
                className={cn(
                  "text-xs",
                  booking.status === "CONFIRMED"
                    ? "text-success"
                    : booking.status === "CANCELLED"
                      ? "text-muted-foreground"
                      : "text-warning",
                )}
              >
                {STATUS_LABEL[booking.status]}
              </p>
              {booking.status !== "CANCELLED" ? (
                <div className="mt-2 flex gap-2">
                  {booking.status === "PENDING" ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => update(booking.id, "confirm")}
                      className="inline-flex min-h-10 items-center rounded-md bg-success/15 px-3 text-sm font-medium text-success"
                    >
                      Confirmar
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => update(booking.id, "cancel")}
                    className="inline-flex min-h-10 items-center rounded-md border border-border px-3 text-sm font-medium text-foreground"
                  >
                    Desmarcar
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
