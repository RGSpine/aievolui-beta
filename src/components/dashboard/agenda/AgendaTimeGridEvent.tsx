"use client";

import type { CalendarEventExternal } from "@schedule-x/calendar";
import {
  appointmentCardSurfaceClasses,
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

/** Evento compacto na grade semanal — estilo Google Calendar / M3. */
export function AgendaTimeGridEvent({ calendarEvent }: Props) {
  const { appointmentsById, canUseConfirmationColors } = useAgendaCalendarContext();
  const item = appointmentsById.get(String(calendarEvent.id));
  const title = calendarEvent.title ?? "";
  const patientColor = (calendarEvent._patientAgendaColor as string | undefined) ?? item?.patientAgendaColor ?? "#1d6fb8";
  // Espaço (se houver) pinta a barra; Intra User / paciente como fallback.
  const spaceColor =
    (calendarEvent._serviceSpaceColor as string | undefined) ?? item?.serviceSpaceColor ?? null;
  const barColor =
    spaceColor ??
    (calendarEvent._professionalColor as string | undefined) ??
    item?.professionalColor ??
    patientColor;
  const spaceName =
    (calendarEvent._serviceSpaceName as string | undefined) ?? item?.serviceSpaceName ?? null;
  const confirmationStatus =
    (calendarEvent._confirmationStatus as string | undefined) ?? item?.confirmationStatus ?? "PENDING_CONFIRMATION";
  const patientName = resolvePatientName(title, item?.patientName);
  const timeText = title.includes("·") ? title.split("·")[0].trim() : null;

  const durationMinutes = appointmentDurationMinutes(item?.startAt, item?.endAt);
  const isCompactSlot = durationMinutes <= 45;

  const surface = appointmentCardSurfaceClasses(
    confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED",
    canUseConfirmationColors,
  );

  const isPending =
    canUseConfirmationColors &&
    isPendingConfirmation(confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED");

  const tooltipParts = [
    patientName,
    timeText,
    spaceName,
    item?.serviceName,
    item?.professionalName,
    isPending ? formatConfirmationStatusLabel(confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED") : null,
  ].filter(Boolean);

  return (
    <div
      className={cn(
        "agenda-time-grid-event flex h-full min-h-0 min-w-0 w-full max-w-full overflow-hidden rounded-md border border-l-[2px] text-foreground",
        "max-lg:items-center max-lg:justify-center max-lg:text-center",
        "lg:border-l-4 lg:text-left",
        surface,
      )}
      style={{ borderLeftColor: barColor }}
      title={tooltipParts.join(" · ")}
    >
      {/* Mobile — nome + horário sempre visíveis */}
      <div className="flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col items-center justify-center gap-0 overflow-hidden px-0.5 py-0.5 lg:hidden">
        <p className="w-full max-w-full truncate text-center text-[9px] font-semibold leading-[1.15]">
          {patientName}
        </p>
        {timeText ? (
          <span className="max-w-full truncate text-[8px] font-medium leading-none opacity-80">
            {timeText}
          </span>
        ) : null}
      </div>

      {/* Desktop — nome e horário prioritários; metadados só em slots altos */}
      <div className="hidden min-h-0 min-w-0 max-w-full flex-1 flex-col justify-center gap-0 overflow-hidden px-1.5 py-0.5 lg:flex">
        <p
          className={cn(
            "min-w-0 font-semibold leading-[1.15]",
            isCompactSlot ? "truncate text-[10px]" : "line-clamp-2 break-words text-[11px]",
          )}
        >
          {patientName}
        </p>
        {timeText ? (
          <span className="min-w-0 truncate text-[10px] font-medium leading-none opacity-80">
            {timeText}
          </span>
        ) : null}
        {!isCompactSlot && spaceName ? (
          <span className="min-w-0 truncate text-[9px] font-medium leading-tight opacity-75">
            {spaceName}
          </span>
        ) : null}
        {!isCompactSlot && item?.serviceName ? (
          <span className="min-w-0 truncate text-[10px] leading-tight opacity-70">
            {item.serviceName}
          </span>
        ) : null}
        {!isCompactSlot && isPending ? (
          <span className="min-w-0 truncate text-[9px] font-medium leading-tight text-warning">
            {formatConfirmationStatusLabel(confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED")}
          </span>
        ) : null}
        {isCompactSlot && isPending ? (
          <span
            className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warning"
            aria-label={formatConfirmationStatusLabel(
              confirmationStatus as "PENDING_CONFIRMATION" | "CONFIRMED",
            )}
          />
        ) : null}
      </div>
    </div>
  );
}
