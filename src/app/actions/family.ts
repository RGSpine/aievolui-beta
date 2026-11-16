"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { firstZodError } from "@/lib/marketplace/schemas";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import {
  writeActiveHealthProfileCookie,
} from "@/lib/b2c/active-profile-server";
import { enforceRateLimit, FAMILY_INVITE_RATE_LIMIT } from "@/lib/rate-limit";
import {
  acceptProfileInvite,
  canManageMembers,
  createProfileMemberInvite,
  listPendingInvitesForEmail,
  listProfileMembers,
  resolveProfileAccess,
  revokeProfileMember,
  updateProfileMember,
  inviteProfileMemberSchema,
  acceptProfileMemberInviteSchema,
  updateProfileMemberSchema,
  revokeProfileMemberSchema,
  type ProfileMemberView,
} from "@/lib/b2c/profile-access";

async function originFromHeaders(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? "https";
    if (!host) return "";
    return `${proto}://${host}`;
  } catch {
    return "";
  }
}

export async function listFamilyMembers(raw: unknown): Promise<
  | { success: true; data: ProfileMemberView[] }
  | { success: false; error: string }
> {
  const parsed = z
    .object({ healthProfileId: z.string().min(1) })
    .safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
  });
  if (!auth.ok) return { success: false, error: auth.error };

  const access = await resolveProfileAccess(
    auth.ctx.patientId,
    auth.ctx.healthProfileId,
  );
  if (!access) return { success: false, error: "Sem acesso a este perfil." };

  const members = await listProfileMembers(access.healthProfileId);
  return { success: true, data: members };
}

export async function inviteProfileMember(raw: unknown): Promise<
  | { success: true; token: string; inviteUrl: string; expiresAt: string }
  | { success: false; error: string }
> {
  const parsed = inviteProfileMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
  });
  if (!auth.ok) return { success: false, error: auth.error };

  const rl = await enforceRateLimit(
    `b2c-family:${auth.ctx.email ?? auth.ctx.patientId}`,
    FAMILY_INVITE_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return { success: false, error: `Tente em ${rl.resetIn}s.` };
  }

  const access = await resolveProfileAccess(
    auth.ctx.patientId,
    auth.ctx.healthProfileId,
  );
  if (!access || !canManageMembers(access)) {
    return {
      success: false,
      error: "Seu papel neste perfil não permite convidar cuidadores.",
    };
  }

  const result = await createProfileMemberInvite({
    healthProfileId: access.healthProfileId,
    invitedByPatientId: auth.ctx.patientId,
    email: parsed.data.email,
    name: parsed.data.name ?? null,
    role: parsed.data.role,
    scopes: parsed.data.scopes,
    expiresInDays: parsed.data.expiresInDays,
  });
  if (!result.ok) return { success: false, error: result.error };

  const origin = await originFromHeaders();
  const inviteUrl = `${origin}/mapa-saude/familia/convite/${result.token}`;
  revalidatePath("/mapa-saude", "layout");

  return {
    success: true,
    token: result.token,
    inviteUrl,
    expiresAt: result.expiresAt,
  };
}

export async function updateFamilyMember(raw: unknown): Promise<
  { success: true } | { success: false; error: string }
> {
  const parsed = updateProfileMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
  });
  if (!auth.ok) return { success: false, error: auth.error };

  const access = await resolveProfileAccess(
    auth.ctx.patientId,
    auth.ctx.healthProfileId,
  );
  if (!access || !canManageMembers(access)) {
    return { success: false, error: "Sem permissão para editar cuidadores." };
  }

  const member = await prisma.healthProfileMember.findFirst({
    where: {
      id: parsed.data.memberId,
      healthProfileId: access.healthProfileId,
      status: { not: "REVOKED" },
    },
    select: { id: true },
  });
  if (!member) return { success: false, error: "Cuidador não encontrado." };

  const result = await updateProfileMember({
    memberId: member.id,
    role: parsed.data.role,
    scopes: parsed.data.scopes,
  });
  if (!result.ok) return { success: false, error: result.error };

  revalidatePath("/mapa-saude", "layout");
  return { success: true };
}

export async function revokeFamilyMember(raw: unknown): Promise<
  { success: true } | { success: false; error: string }
> {
  const parsed = revokeProfileMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
  });
  if (!auth.ok) return { success: false, error: auth.error };

  const access = await resolveProfileAccess(
    auth.ctx.patientId,
    auth.ctx.healthProfileId,
  );
  if (!access || !canManageMembers(access)) {
    return { success: false, error: "Sem permissão para revogar cuidadores." };
  }

  const member = await prisma.healthProfileMember.findFirst({
    where: {
      id: parsed.data.memberId,
      healthProfileId: access.healthProfileId,
    },
    select: { id: true },
  });
  if (!member) return { success: false, error: "Cuidador não encontrado." };

  const result = await revokeProfileMember(member.id);
  if (!result.ok) return { success: false, error: result.error };

  revalidatePath("/mapa-saude", "layout");
  return { success: true };
}

export async function acceptFamilyInvite(raw: unknown): Promise<
  | { success: true; healthProfileId: string; profileName: string }
  | { success: false; error: string }
> {
  const parsed = acceptProfileMemberInviteSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext();
  if (!auth.ok) return { success: false, error: auth.error };

  const result = await acceptProfileInvite({
    token: parsed.data.token,
    patientId: auth.ctx.patientId,
    patientEmail: auth.ctx.email,
  });
  if (!result.ok) return { success: false, error: result.error };

  await writeActiveHealthProfileCookie(result.healthProfileId);
  revalidatePath("/mapa-saude", "layout");
  return {
    success: true,
    healthProfileId: result.healthProfileId,
    profileName: result.profileName,
  };
}

export type PendingFamilyInviteView = {
  id: string;
  healthProfileId: string;
  profileName: string;
  ownerName: string;
  relationship: string | null;
  role: string;
  createdAt: string;
};

/** Convites pendentes para o e-mail da conta logada (mostrados no mapa). */
export async function getPendingFamilyInvites(): Promise<
  | { success: true; data: PendingFamilyInviteView[] }
  | { success: false; error: string }
> {
  const auth = await requireB2cPatientContext();
  if (!auth.ok) return { success: false, error: auth.error };

  const rows = await listPendingInvitesForEmail(auth.ctx.email);
  return {
    success: true,
    data: rows.map((row) => ({
      id: row.id,
      healthProfileId: row.healthProfileId,
      profileName: row.healthProfile.name,
      ownerName: row.healthProfile.patient.name,
      relationship: row.healthProfile.relationship,
      role: row.role,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
