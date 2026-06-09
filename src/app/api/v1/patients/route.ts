import type { NextRequest } from "next/server";
import { apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { listPatientsForUser } from "@/server/services/patients";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Lista pacientes do profissional — isolamento por userId (LGPD). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/patients",
  );
  if (!auth.ok) {
    return auth.response;
  }

  const patients = await listPatientsForUser(auth.ctx.dbUser.id);
  return apiV1Ok({ patients });
}
