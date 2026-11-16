import "server-only";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import {
  normalizeEmail,
  normalizeScopes,
  scopesForRole,
  type ProfileMemberRole,
  type ProfileScope,
} from "./schemas";
import {
  generateProfileInviteToken,
  hashProfileInviteToken,
} from "./token";

export type CreateProfileInviteResult =
  | { ok: true; memberId: string; token: string; expiresAt: string }
  | { ok: false; error: string };

const INVITE_TTL_DAYS_DEFAULT = 7;

/**
 * Cria convite para um cuidador co-gerir o perfil.
 * - Um convite pendente por e-mail/perfil é reaproveitado (novo token).
 * - O token em claro só é retornado uma vez.
 */
export async function createProfileMemberInvite(params: {
  healthProfileId: string;
  invitedByPatientId: string;
  email: string;
  name?: string | null;
  role: Exclude<ProfileMemberRole, "OWNER">;
  scopes?: ProfileScope[];
  expiresInDays?: number;
}): Promise<CreateProfileInviteResult> {
  const email = normalizeEmail(params.email);
  if (!email) return { ok: false, error: "Informe um e-mail válido." };

  const profile = await prisma.healthProfile.findUnique({
    where: { id: params.healthProfileId },
    select: {
      id: true,
      patientId: true,
      patient: { select: { email: true } },
    },
  });
  if (!profile) return { ok: false, error: "Perfil não encontrado." };
  if (normalizeEmail(profile.patient.email) === email) {
    return {
      ok: false,
      error: "O titular do perfil já tem acesso total.",
    };
  }

  const existing = await prisma.healthProfileMember.findFirst({
    where: {
      healthProfileId: params.healthProfileId,
      invitedEmail: email,
      status: { in: ["INVITED", "ACTIVE"] },
    },
    select: { id: true, status: true },
  });
  if (existing?.status === "ACTIVE") {
    return { ok: false, error: "Esta pessoa já cuida deste perfil." };
  }

  const token = generateProfileInviteToken();
  const tokenHash = hashProfileInviteToken(token);
  const ttlDays = params.expiresInDays ?? INVITE_TTL_DAYS_DEFAULT;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  const role = params.role;
  const scopes = normalizeScopes(params.scopes ?? scopesForRole(role));

  // Se o convidado já tem conta no app, linkamos o Patient desde já.
  const invitedPatient = await prisma.patient.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });

  const memberId = await prisma.$transaction(async (tx) => {
    if (existing) {
      await tx.healthProfileMember.update({
        where: { id: existing.id },
        data: {
          inviteTokenHash: tokenHash,
          inviteExpiresAt: expiresAt,
          role,
          scopes,
          invitedName: params.name ? sanitizeText(params.name).slice(0, 200) : null,
          memberPatientId: invitedPatient?.id ?? null,
          status: "INVITED",
          revokedAt: null,
        },
      });
      return existing.id;
    }
    const created = await tx.healthProfileMember.create({
      data: {
        healthProfileId: params.healthProfileId,
        invitedByPatientId: params.invitedByPatientId,
        invitedEmail: email,
        invitedName: params.name ? sanitizeText(params.name).slice(0, 200) : null,
        memberPatientId: invitedPatient?.id ?? null,
        role,
        scopes,
        status: "INVITED",
        inviteTokenHash: tokenHash,
        inviteExpiresAt: expiresAt,
      },
      select: { id: true },
    });
    return created.id;
  });

  return {
    ok: true,
    memberId,
    token,
    expiresAt: expiresAt.toISOString(),
  };
}

export type AcceptProfileInviteResult =
  | {
      ok: true;
      healthProfileId: string;
      profileName: string;
      role: ProfileMemberRole;
      scopes: ProfileScope[];
    }
  | { ok: false; error: string };

/**
 * Aceita um convite. Exige que o e-mail do convite bata com o e-mail da conta
 * do usuário logado (não aceita convite de terceiros).
 */
export async function acceptProfileInvite(params: {
  token: string;
  patientId: string;
  patientEmail: string | null;
}): Promise<AcceptProfileInviteResult> {
  const tokenHash = hashProfileInviteToken(params.token);
  const member = await prisma.healthProfileMember.findUnique({
    where: { inviteTokenHash: tokenHash },
    select: {
      id: true,
      healthProfileId: true,
      invitedEmail: true,
      memberPatientId: true,
      role: true,
      scopes: true,
      status: true,
      inviteExpiresAt: true,
      healthProfile: { select: { name: true, patientId: true } },
    },
  });
  if (!member) {
    return { ok: false, error: "Convite inválido ou já utilizado." };
  }
  if (member.status === "ACTIVE") {
    return {
      ok: true,
      healthProfileId: member.healthProfileId,
      profileName: member.healthProfile.name,
      role: member.role as ProfileMemberRole,
      scopes: normalizeScopes(member.scopes),
    };
  }
  if (member.status !== "INVITED") {
    return { ok: false, error: "Este convite não está mais ativo." };
  }
  if (
    member.inviteExpiresAt &&
    member.inviteExpiresAt.getTime() < Date.now()
  ) {
    return { ok: false, error: "Convite expirado. Peça um novo link." };
  }
  if (member.healthProfile.patientId === params.patientId) {
    return { ok: false, error: "Este perfil já é seu." };
  }

  const accountEmail = normalizeEmail(params.patientEmail);
  const inviteEmail = normalizeEmail(member.invitedEmail);
  if (inviteEmail && accountEmail !== inviteEmail) {
    return {
      ok: false,
      error: `Este convite foi enviado para ${inviteEmail}. Entre com essa conta.`,
    };
  }
  if (
    member.memberPatientId &&
    member.memberPatientId !== params.patientId
  ) {
    return {
      ok: false,
      error: "Este convite está vinculado a outra conta.",
    };
  }

  await prisma.healthProfileMember.update({
    where: { id: member.id },
    data: {
      status: "ACTIVE",
      acceptedAt: new Date(),
      memberPatientId: params.patientId,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    },
  });

  return {
    ok: true,
    healthProfileId: member.healthProfileId,
    profileName: member.healthProfile.name,
    role: member.role as ProfileMemberRole,
    scopes: normalizeScopes(member.scopes),
  };
}

export async function updateProfileMember(params: {
  memberId: string;
  role?: Exclude<ProfileMemberRole, "OWNER">;
  scopes?: ProfileScope[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const member = await prisma.healthProfileMember.findUnique({
    where: { id: params.memberId },
    select: { id: true, status: true },
  });
  if (!member) return { ok: false, error: "Convite não encontrado." };

  const data: {
    role?: Exclude<ProfileMemberRole, "OWNER">;
    scopes?: ProfileScope[];
  } = {};
  if (params.role) data.role = params.role;
  if (params.scopes) {
    data.scopes = normalizeScopes(
      params.scopes.length > 0
        ? params.scopes
        : scopesForRole(params.role ?? "CAREGIVER"),
    );
  }
  if (Object.keys(data).length === 0) {
    return { ok: false, error: "Nada para atualizar." };
  }

  await prisma.healthProfileMember.update({
    where: { id: member.id },
    data,
  });
  return { ok: true };
}

export async function revokeProfileMember(
  memberId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const member = await prisma.healthProfileMember.findUnique({
    where: { id: memberId },
    select: { id: true },
  });
  if (!member) return { ok: false, error: "Convite não encontrado." };
  await prisma.healthProfileMember.update({
    where: { id: member.id },
    data: {
      status: "REVOKED",
      revokedAt: new Date(),
      inviteTokenHash: null,
      inviteExpiresAt: null,
    },
  });
  return { ok: true };
}

/** Convites pendentes para o e-mail da conta (banner "aceitar"). */
export async function listPendingInvitesForEmail(email: string | null) {
  const normalized = normalizeEmail(email);
  if (!normalized) return [];
  const rows = await prisma.healthProfileMember.findMany({
    where: {
      invitedEmail: normalized,
      status: "INVITED",
      OR: [
        { inviteExpiresAt: null },
        { inviteExpiresAt: { gt: new Date() } },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      healthProfileId: true,
      invitedName: true,
      role: true,
      createdAt: true,
      healthProfile: {
        select: {
          name: true,
          relationship: true,
          patient: { select: { name: true } },
        },
      },
    },
  });
  return rows;
}
