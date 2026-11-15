import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";
import { listClinicalChatPatientsForApi } from "@/server/services/clinical-chat-api";

/** Pacientes com evolução — lista do chat clínico (Ester). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/clinical-chat/patients",
  );
  if (!auth.ok) return auth.response;

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  const result = await listClinicalChatPatientsForApi(
    {
      id: auth.ctx.dbUser.id,
      plan: auth.ctx.dbUser.plan,
      email: auth.ctx.email,
      isInfluencer: auth.ctx.dbUser.isInfluencer,
    },
    intra.activeIntraUser,
  );
  if (!result.ok) {
    return apiV1Error(result.code, result.error, result.status);
  }

  return apiV1Ok({ patients: result.patients });
}
