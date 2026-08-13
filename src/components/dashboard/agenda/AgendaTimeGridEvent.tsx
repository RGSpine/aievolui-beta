"use client";

import type { CalendarEventExternal } from "@schedule-x/calendar";
import {
  appointmentGridFillClasses,
  formatConfirmationStatusLabel,
  isPendingConfirmation,
} from "@/lib/appointment-confirmation";
import { cn } from "@/lib/utils";
import { useAgendaCalendarContext } from "@/components/dashboard/agenda/AgendaCalendarContext";

type Props = {
  calendarEvent: CalendarEventExternal;
};

function resolvePatientName(
  title: string,
  patientName: string | undefined,
): string {
  if (patientName?.trim()) return patientName.trim();
  const parts = title.split("·");
  return (parts.length > 1 ? parts[parts.length - 1] : title).trim();
}

function appointmentDurationMinutes(
  startAt: Date | string | undefined,
  endAt: Date | string | undefined,
): number {
  if (!startAt || !endAt) return 60;
  const ms = new Date(endAt).getTime() - new Date(startAt).getTime();
  return ms > 0 ? ms / 60_000 : 60;
}

/**
 * Evento na grade.
 * Em ≤60 min a altura da célula não cabe 3 linhas — usa 2 linhas:
 *   Nome
 *   08:00 · Falta confirmar
 * Em slots maiores, nome / hora / status em linhas separadas.
 */
export function AgendaTimeGridEvent({ calendarEvent }: Props) {
  const { appointmentsById, canUseConfirmationColors } = useAgendaCalendarContext();
  const item = appointmentsById.get(String(calendarEvent.id));
  const title = calendarEvent.title ?? "";
  const patientColor =
    (calendarEvent._patientAgendaColor as string | undefined) ??
    item?.patientAgendaColor ??
    "#1d6fb8";
  const spaceColor =
    (calendarEvent._serviceSpaceColor as string | undefined) ?? item?.serviceSpaceColor ?? null;
  const barColor =
    spaceColor ??
    (calendarEvent._professionalColor as string | undefined) ??
    item?.professionalColor ??
    patientColor;

  const confirmationStatus =
    (calendarEvent._confirmationStatus as string | undefined) ??
    item?.confirmationStatus ??
    "PENDING_CONFIRMATION";
  const patientName = resolvePatientName(title, item?.patientName);
  const timeText = title.includes("·") ? title.split("·")[0]!.trim() : null;

  const durationMinutes = appointmentDurationMinutes(item?.startAt, item?.endAt);
  /** 1h (e menores): layout compacto em 2 linhas para não cortar “Falta confirmar”. */
  const isHourOrShorter = durationMinutes <= 60;

  const fill = appointmentGridFillClasses(
    confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED",
    canUseConfirmationColors,
  );

  const isPending =
    canUseConfirmationColors &&
    isPendingConfirmation(confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED");

  const pendingLabel = formatConfirmationStatusLabel(
    confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED",
  );

  const metaLine = [timeText, isPending ? pendingLabel : null].filter(Boolean).join(" · ");

  const tooltip = [patientName, timeText, isPending ? pendingLabel : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={cn(
        "agenda-time-grid-event flex h-full min-h-0 min-w-0 w-full max-w-full flex-col justify-start overflow-hidden rounded-sm border-0 text-foreground",
        fill,
      )}
      style={{
        boxShadow: `inset 3px 0 0 0 ${barColor}`,
      }}
      title={tooltip}
    >
      <div
        className={cn(
          "flex min-h-0 min-w-0 w-full flex-1 flex-col justify-start overflow-hidden py-0.5 pl-2 pr-1",
          isHourOrShorter ? "gap-0" : "gap-0.5",
          "max-lg:items-center max-lg:justify-center max-lg:px-0.5 max-lg:text-center",
          "lg:items-stretch lg:text-left",
        )}
      >
        <p
          className={cn(
            "min-w-0 shrink-0 truncate font-semibold leading-none max-lg:text-center",
            isHourOrShorter ? "text-[10px]" : "text-[10px] lg:text-[11px] leading-snug",
          )}
        >
          {patientName}
        </p>

        {isHourOrShorter ? (
          metaLine ? (
            <span className="flex min-w-0 shrink-0 items-baseline justify-center gap-1 overflow-hidden text-[9px] leading-none max-lg:text-center lg:justify-start">
              {timeText ? (
                <span className="shrink-0 font-medium opacity-80">{timeText}</span>
              ) : null}
              {timeText && isPending ? (
                <span className="shrink-0 opacity-40" aria-hidden>
                  ·
                </span>
              ) : null}
              {isPending ? (
                <span className="min-w-0 truncate font-medium text-warning">{pendingLabel}</span>
              ) : null}
            </span>
          ) : null
        ) : (
          <>
            {timeText ? (
              <span className="min-w-0 shrink-0 truncate text-[10px] font-medium leading-snug opacity-80 max-lg:text-center">
                {timeText}
              </span>
            ) : null}
            {isPending ? (
              <span className="min-w-0 shrink-0 truncate text-[9px] font-medium leading-snug text-warning max-lg:text-center">
                {pendingLabel}
              </span>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
