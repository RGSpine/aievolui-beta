import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { getPatientMapHome } from "@/app/actions/b2c-health";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Capa do Mapa de Saúde. */
export async function GET(_request: NextRequest) {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/home");
  if (!auth.ok) return auth.response;

  const home = await getPatientMapHome();
  if (!home.success) {
    return apiV1Error("PATIENT_HOME_FAILED", home.error, 401);
  }

  return apiV1Ok({
    ...home.data,
    healthProfileId: auth.ctx.healthProfileId,
    profiles: auth.ctx.profiles.map((profile) => ({
      id: profile.id,
      name: profile.name,
      relationship: profile.relationship,
      isPrimary: profile.isPrimary,
    })),
  });
}
