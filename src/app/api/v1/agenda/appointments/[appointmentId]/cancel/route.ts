import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { cancelAppointmentForUser } from "@/server/services/appointments";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ appointmentId: string }> };

/** Cancela marcação (status CANCELLED). */
export async function POST(_request: NextRequest, { params }: RouteParams) {
  const auth = await requireApiV1Auth(
    _request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/agenda/appointments:cancel",
  );
  if (!auth.ok) return auth.response;

  const { appointmentId } = await params;
  const result = await cancelAppointmentForUser(auth.ctx.dbUser.id, { appointmentId });

  if (!result.success) {
    return apiV1Error("AGENDA_CANCEL_FAILED", result.error, 400);
  }

  return apiV1Ok({ id: result.data?.id });
}
