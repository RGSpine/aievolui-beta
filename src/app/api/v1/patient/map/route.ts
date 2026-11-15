import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { isPatientMapSectionSlug } from "@/lib/b2c/patient-map-sections";
import { getHealthMapSnapshot } from "@/app/actions/b2c-health";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Recorte do Mapa de Saúde (uma função por vez). */
export async function GET(request: NextRequest) {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/map");
  if (!auth.ok) return auth.response;

  const raw = request.nextUrl.searchParams.get("section")?.trim() ?? "";
  if (!isPatientMapSectionSlug(raw)) {
    return apiV1Error("INVALID_SECTION", "Função do mapa desconhecida.", 400);
  }

  const snapshot = await getHealthMapSnapshot(raw);
  if (!snapshot.success) {
    return apiV1Error("PATIENT_MAP_FAILED", snapshot.error, 401);
  }

  return apiV1Ok(snapshot.data);
}
