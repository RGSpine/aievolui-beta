import { AppointmentConfirmationStatus } from "@prisma/client";
import type { AppointmentConfirmationStatusValue } from "@/lib/appointment-fields-schema";

export const CONFIRMATION_STATUS_LABELS: Record<AppointmentConfirmationStatus, string> = {
  PENDING_CONFIRMATION: "Falta confirmar",
  CONFIRMED: "Confirmado",
};

export type ConfirmationStatusGuess = "PENDING_CONFIRMATION" | "CONFIRMED" | null | undefined;

function confirmationStatusKey(
  status: AppointmentConfirmationStatus | AppointmentConfirmationStatusValue,
): "CONFIRMED" | "PENDING_CONFIRMATION" {
  const key = String(status);
  return key === AppointmentConfirmationStatus.CONFIRMED ? "CONFIRMED" : "PENDING_CONFIRMATION";
}

export function resolveConfirmationStatusFromGuess(
  guess: ConfirmationStatusGuess,
): AppointmentConfirmationStatus {
  if (guess === AppointmentConfirmationStatus.CONFIRMED) {
    return AppointmentConfirmationStatus.CONFIRMED;
  }
  return AppointmentConfirmationStatus.PENDING_CONFIRMATION;
}

export function appointmentCardSurfaceClasses(
  status: AppointmentConfirmationStatus | AppointmentConfirmationStatusValue,
  colorsEnabled: boolean,
): string {
  if (!colorsEnabled) {
    return "bg-slate-100 dark:bg-slate-800";
  }
  if (confirmationStatusKey(status) === "CONFIRMED") {
    return "bg-green-100 border border-green-300 dark:bg-emerald-800 dark:border-emerald-500";
  }
  return "bg-yellow-100 border border-yellow-300 dark:bg-amber-800 dark:border-amber-500";
}

export function confirmationBadgeClasses(
  status: AppointmentConfirmationStatus | AppointmentConfirmationStatusValue,
): string {
  if (confirmationStatusKey(status) === "CONFIRMED") {
    return "border-green-500/50 text-green-800 dark:border-emerald-300 dark:text-emerald-50 dark:bg-emerald-900/40";
  }
  return "border-yellow-500/50 text-yellow-800 dark:border-amber-300 dark:text-amber-50 dark:bg-amber-900/40";
}

export function formatConfirmationStatusLabel(
  status: AppointmentConfirmationStatus | AppointmentConfirmationStatusValue,
): string {
  if (confirmationStatusKey(status) === "CONFIRMED") {
    return CONFIRMATION_STATUS_LABELS.CONFIRMED;
  }
  return CONFIRMATION_STATUS_LABELS.PENDING_CONFIRMATION;
}

export function isPendingConfirmation(
  status: AppointmentConfirmationStatus | AppointmentConfirmationStatusValue,
): boolean {
  return confirmationStatusKey(status) === "PENDING_CONFIRMATION";
}
