import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { getHealthCareProfiles, updateB2cPatientProfile } from "@/app/actions/b2c-health";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

/** Perfil do paciente (titular): leitura para o app completar cadastro. */
export async function GET(_request: NextRequest) {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/profile");
  if (!auth.ok) return auth.response;

  const result = await getHealthCareProfiles();
  if (!result.success) {
    return apiV1Error("PATIENT_PROFILE_FAILED", result.error, 401);
  }
  const primary =
    result.data.profiles.find((profile) => profile.id === auth.ctx.healthProfileId) ??
    result.data.profiles.find((profile) => profile.isPrimary) ??
    null;

  return apiV1Ok({
    email: result.data.email,
    activeProfileId: auth.ctx.healthProfileId,
    profileComplete: auth.ctx.profileComplete,
    name: primary?.name ?? "",
    phone: primary?.phone ?? null,
    dateOfBirth: primary?.dateOfBirth ?? null,
    relationship: primary?.relationship ?? null,
  });
}

/** Atualiza nome, telefone e nascimento do titular (mesma regra da web). */
export async function PATCH(request: NextRequest) {
  const auth = await requirePatientApi(API_V1_WRITE_RATE_LIMIT, "api/v1/patient/profile");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const payload = typeof body === "object" && body ? body : {};
  const result = await updateB2cPatientProfile({
    ...payload,
    healthProfileId: auth.ctx.healthProfileId,
  });
  if (!result.success) {
    return apiV1Error("PATIENT_PROFILE_FAILED", result.error, 400);
  }
  return apiV1Ok({ saved: true });
}
