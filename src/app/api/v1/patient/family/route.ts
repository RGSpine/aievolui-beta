import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import {
  acceptFamilyInvite,
  getPendingFamilyInvites,
  inviteProfileMember,
  listFamilyMembers,
  revokeFamilyMember,
} from "@/app/actions/family";
import {
  API_V1_READ_RATE_LIMIT,
  API_V1_WRITE_RATE_LIMIT,
} from "@/lib/rate-limit";
import {
  canManageMembers,
  resolveProfileAccess,
} from "@/lib/b2c/profile-access";

const acceptSchema = z.object({ token: z.string().min(16).max(120) });
const inviteSchema = z.object({
  email: z.string().email().max(320),
  name: z.string().trim().max(200).optional(),
  role: z.enum(["GUARDIAN", "CAREGIVER", "VIEWER"]).optional(),
});
const revokeSchema = z.object({ memberId: z.string().min(1).max(64) });

/** Lista cuidadores do perfil ativo + convites pendentes para a conta. */
export async function GET(_request: NextRequest) {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/family");
  if (!auth.ok) return auth.response;

  const members = await listFamilyMembers({
    healthProfileId: auth.ctx.healthProfileId,
  });
  const pending = await getPendingFamilyInvites();
  const access = await resolveProfileAccess(
    auth.ctx.patientId,
    auth.ctx.healthProfileId,
  );

  return apiV1Ok({
    members: members.success ? members.data : [],
    canManage: access ? canManageMembers(access) : false,
    pendingInvites: pending.success ? pending.data : [],
  });
}

/** Cria convite de cuidador (body com e-mail) ou aceita convite (body com token). */
export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/patient/family/invite",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const payload = typeof body === "object" && body ? (body as Record<string, unknown>) : {};
  if (typeof payload.token === "string") {
    const parsed = acceptSchema.safeParse(payload);
    if (!parsed.success) {
      return apiV1Error("INVALID_TOKEN", "Convite inválido.", 400);
    }
    const result = await acceptFamilyInvite({ token: parsed.data.token });
    if (!result.success) {
      return apiV1Error("INVITE_ACCEPT_FAILED", result.error, 400);
    }
    return apiV1Ok({
      healthProfileId: result.healthProfileId,
      profileName: result.profileName,
    });
  }

  const parsed = inviteSchema.safeParse(payload);
  if (!parsed.success) {
    return apiV1Error("INVALID_BODY", "Informe um e-mail válido.", 400);
  }
  const result = await inviteProfileMember({
    healthProfileId: auth.ctx.healthProfileId,
    email: parsed.data.email,
    name: parsed.data.name,
    role: parsed.data.role ?? "CAREGIVER",
  });
  if (!result.success) {
    return apiV1Error("INVITE_CREATE_FAILED", result.error, 400);
  }
  return apiV1Ok({
    token: result.token,
    inviteUrl: result.inviteUrl,
    expiresAt: result.expiresAt,
  });
}

/** Revoga um cuidador do perfil ativo. */
export async function DELETE(request: NextRequest) {
  const auth = await requirePatientApi(
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/patient/family",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_BODY", "Informe o cuidador.", 400);
  }
  const result = await revokeFamilyMember({
    healthProfileId: auth.ctx.healthProfileId,
    memberId: parsed.data.memberId,
  });
  if (!result.success) {
    return apiV1Error("INVITE_REVOKE_FAILED", result.error, 400);
  }
  return apiV1Ok({ ok: true });
}
