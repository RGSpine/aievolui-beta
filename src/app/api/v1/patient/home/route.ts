import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { getPatientMapHome } from "@/app/actions/b2c-health";
import { getPendingFamilyInvites } from "@/app/actions/family";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Capa do Mapa de Saúde. */
export async function GET(_request: NextRequest) {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/home");
  if (!auth.ok) return auth.response;

  const home = await getPatientMapHome();
  if (!home.success) {
    return apiV1Error("PATIENT_HOME_FAILED", home.error, 401);
  }

  // Convites familiares pendentes (best effort: não bloqueia a home).
  let pendingFamilyInvites: Array<{
    id: string;
    profileName: string;
    ownerName: string;
    relationship: string | null;
  }> = [];
  try {
    const invites = await getPendingFamilyInvites();
    if (invites.success) {
      pendingFamilyInvites = invites.data.map((invite) => ({
        id: invite.id,
        profileName: invite.profileName,
        ownerName: invite.ownerName,
        relationship: invite.relationship,
      }));
    }
  } catch {
    pendingFamilyInvites = [];
  }

  return apiV1Ok({
    ...home.data,
    healthProfileId: auth.ctx.healthProfileId,
    profiles: auth.ctx.profiles.map((profile) => ({
      id: profile.id,
      name: profile.name,
      relationship: profile.relationship,
      isPrimary: profile.isPrimary,
      role: profile.role ?? "OWNER",
      isOwner: profile.isOwner ?? true,
      ownerName: profile.ownerName ?? null,
    })),
    pendingFamilyInvites,
  });
}
