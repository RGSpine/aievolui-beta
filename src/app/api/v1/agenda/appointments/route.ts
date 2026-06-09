import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  createAppointmentForUser,
  listAppointmentsInRangeForUser,
} from "@/server/services/appointments";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

function serializeAppointment(row: {
  id: string;
  patientId: string;
  patientName: string;
  startAt: Date;
  endAt: Date;
  status: string;
  title: string | null;
  timezoneAtBooking: string;
  source: string;
}) {
  return {
    ...row,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
  };
}

/** Lista marcações no intervalo [start, end) — query: ?start=ISO&end=ISO */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/agenda/appointments",
  );
  if (!auth.ok) return auth.response;

  const startRaw = request.nextUrl.searchParams.get("start");
  const endRaw = request.nextUrl.searchParams.get("end");
  if (!startRaw || !endRaw) {
    return apiV1Error("INVALID_QUERY", "Parâmetros start e end são obrigatórios (ISO 8601).", 400);
  }

  const result = await listAppointmentsInRangeForUser(auth.ctx.dbUser.id, {
    start: startRaw,
    end: endRaw,
  });
  if (!result.success) {
    return apiV1Error("AGENDA_LIST_FAILED", result.error, 400);
  }

  return apiV1Ok({
    appointments: (result.data ?? []).map(serializeAppointment),
  });
}

/** Cria marcação — body JSON (patientId ou newPatientName, startAt, endAt, …). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/agenda/appointments:create",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const result = await createAppointmentForUser(auth.ctx.dbUser.id, body);
  if (!result.success) {
    return apiV1Error(
      result.suggestedSlots ? "SCHEDULE_CONFLICT" : "AGENDA_CREATE_FAILED",
      result.error,
      result.suggestedSlots ? 409 : 400,
    );
  }

  return apiV1Ok(
    {
      id: result.data?.id,
      createdPatient: result.createdPatient ?? false,
      suggestedSlots: result.suggestedSlots,
    },
    { status: 201 },
  );
}
