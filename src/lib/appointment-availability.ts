import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Intervalos [start, end) em UTC: toque no `end` exato do outro não conta como sobreposição.
 */
export function appointmentIntervalsOverlap(
  startA: Date,
  endA: Date,
  startB: Date,
  endB: Date
): boolean {
  return startA < endB && endA > startB;
}

export type OverlapCheckResult = {
  overlapping: boolean;
  conflictingAppointmentId?: string;
};

/**
 * Marcações `CANCELLED` não ocupam slot.
 */
export async function findAppointmentOverlap(
  professionalUserId: string,
  startAt: Date,
  endAt: Date,
  options?: { excludeAppointmentId?: string }
): Promise<OverlapCheckResult> {
  const where: Prisma.AppointmentWhereInput = {
    professionalUserId,
    status: { not: "CANCELLED" },
    startAt: { lt: endAt },
    endAt: { gt: startAt },
    ...(options?.excludeAppointmentId
      ? { id: { not: options.excludeAppointmentId } }
      : {}),
  };

  const row = await prisma.appointment.findFirst({
    where,
    select: { id: true },
  });

  return {
    overlapping: !!row,
    conflictingAppointmentId: row?.id,
  };
}
