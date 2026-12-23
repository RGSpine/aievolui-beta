import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { updateHealthPanoramaReview } from "@/app/actions/b2c-health";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

/** "Corrigir panorama" — o paciente ajusta o texto do seu estado de saúde. */
export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(API_V1_WRITE_RATE_LIMIT, "api/v1/patient/panorama", {
    scope: "INTAKE",
  });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const payload = typeof body === "object" && body ? body : {};
  const result = await updateHealthPanoramaReview({
    ...payload,
    healthProfileId: auth.ctx.healthProfileId,
  });
  if (!result.success) {
    return apiV1Error("PANORAMA_FAILED", result.error, 400);
  }
  return apiV1Ok({ panorama: result.panorama });
}
