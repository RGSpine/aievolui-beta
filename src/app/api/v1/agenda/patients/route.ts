import type { NextRequest } from "next/server";
import { apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { listAppointmentPatientsForUser } from "@/server/services/appointments";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Pacientes disponíveis para agendamento (picker). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/agenda/patients",
  );
  if (!auth.ok) return auth.response;

  const result = await listAppointmentPatientsForUser(auth.ctx.dbUser.id);
  if (!result.success) {
    return apiV1Ok({ patients: [] });
  }

  return apiV1Ok({ patients: result.data ?? [] });
}
