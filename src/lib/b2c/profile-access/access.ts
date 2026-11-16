import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "./token";
import {
  normalizeScopes,
  scopesForRole,
  type ProfileMemberRole,
  type ProfileMemberStatus,
  type ProfileScope,
} from "./schemas";

export type ProfileAccess = {
  healthProfileId: string;
  /** OWNER | GUARDIAN | CAREGIVER | VIEWER */
  role: ProfileMemberRole;
  /** true se o acesso vem do próprio Patient dono do perfil. */
  isOwner: boolean;
  scopes: ProfileScope[];
};

export type ProfileAccessProfile = {
  id: string;
  name: string;
  relationship: string | null;
  dateOfBirth: Date | null;
  isPrimary: boolean;
  role: ProfileMemberRole;
  isOwner: boolean;
  /** Nome do titular quando o perfil não é do próprio paciente. */
  ownerName?: string | null;
};

const PROFILE_SELECT = {
  id: true,
  name: true,
  relationship: true,
  dateOfBirth: true,
  isPrimary: true,
  patientId: true,
} as const;

function resolveRole(row: {
  role: string;
  scopes: unknown;
}): { role: ProfileMemberRole; scopes: ProfileScope[] } {
  const role = row.role as ProfileMemberRole;
  const explicit = normalizeScopes(row.scopes);
  // Se o convidante não escolheu escopos, aplica o default do papel (sem VIEW duplicado).
  const base = explicit.length <= 1 ? scopesForRole(role) : explicit;
  return { role, scopes: normalizeScopes(base) };
}

/**
 * Perfis que o paciente pode abrir: os próprios (dono) + os que é membro ACTIVE.
 * Nunca inclui perfis `relationship=self` de outra pessoa sem consentimento.
 */
export async function listAccessibleProfiles(
  patientId: string,
): Promise<ProfileAccessProfile[]> {
  const [owned, memberships] = await Promise.all([
    prisma.healthProfile.findMany({
      where: { patientId },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      select: PROFILE_SELECT,
    }),
    prisma.healthProfileMember.findMany({
      where: {
        memberPatientId: patientId,
        status: "ACTIVE",
      },
      orderBy: { acceptedAt: "asc" },
      select: {
        role: true,
        scopes: true,
        healthProfile: {
          select: {
            ...PROFILE_SELECT,
            patient: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const ownedViews: ProfileAccessProfile[] = owned.map((profile) => ({
    id: profile.id,
    name: profile.name,
    relationship: profile.relationship,
    dateOfBirth: profile.dateOfBirth,
    isPrimary: profile.isPrimary,
    role: "OWNER",
    isOwner: true,
    ownerName: null,
  }));

  const memberViews: ProfileAccessProfile[] = memberships
    .filter((row) => row.healthProfile.patientId !== patientId)
    .map((row) => {
      const { role } = resolveRole({
        role: row.role,
        scopes: row.scopes,
      });
      return {
        id: row.healthProfile.id,
        name: row.healthProfile.name,
        relationship: row.healthProfile.relationship,
        dateOfBirth: row.healthProfile.dateOfBirth,
        isPrimary: false,
        role,
        isOwner: false,
        ownerName: row.healthProfile.patient.name,
      };
    });

  return [...ownedViews, ...memberViews];
}

/** Acesso do paciente a um perfil específico (dono ou membro ACTIVE). */
export async function resolveProfileAccess(
  patientId: string,
  healthProfileId: string,
): Promise<ProfileAccess | null> {
  const profile = await prisma.healthProfile.findUnique({
    where: { id: healthProfileId },
    select: { id: true, patientId: true },
  });
  if (!profile) return null;

  if (profile.patientId === patientId) {
    return {
      healthProfileId: profile.id,
      role: "OWNER",
      isOwner: true,
      scopes: scopesForRole("OWNER"),
    };
  }

  const member = await prisma.healthProfileMember.findFirst({
    where: {
      healthProfileId: profile.id,
      memberPatientId: patientId,
      status: "ACTIVE",
    },
    select: { role: true, scopes: true },
  });
  if (!member) return null;

  const { role, scopes } = resolveRole(member);
  return {
    healthProfileId: profile.id,
    role,
    isOwner: false,
    scopes,
  };
}

export type ScopeCheck =
  | { ok: true; access: ProfileAccess }
  | { ok: false; error: string; status: 403 };

/**
 * Garante que o paciente tem o escopo pedido no perfil.
 * `VIEW` é sempre exigido implicitamente.
 */
export async function requireProfileScope(
  patientId: string,
  healthProfileId: string,
  scope: ProfileScope,
): Promise<ScopeCheck> {
  const access = await resolveProfileAccess(patientId, healthProfileId);
  if (!access) {
    return {
      ok: false,
      error: "Você não tem acesso a este perfil.",
      status: 403,
    };
  }
  if (scope !== "VIEW" && !access.scopes.includes(scope)) {
    return {
      ok: false,
      error: "Seu papel neste perfil não permite esta ação.",
      status: 403,
    };
  }
  return { ok: true, access };
}

/** Membro pode gerenciar convites deste perfil? */
export function canManageMembers(access: ProfileAccess): boolean {
  return access.scopes.includes("MANAGE_MEMBERS");
}

export type ProfileMemberView = {
  id: string;
  memberPatientId: string | null;
  invitedEmail: string | null;
  invitedName: string | null;
  role: ProfileMemberRole;
  status: ProfileMemberStatus;
  scopes: ProfileScope[];
  acceptedAt: string | null;
  createdAt: string;
  inviteExpiresAt: string | null;
};

export async function listProfileMembers(
  healthProfileId: string,
): Promise<ProfileMemberView[]> {
  const rows = await prisma.healthProfileMember.findMany({
    where: { healthProfileId, status: { not: "REVOKED" } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      memberPatientId: true,
      invitedEmail: true,
      invitedName: true,
      role: true,
      status: true,
      scopes: true,
      acceptedAt: true,
      createdAt: true,
      inviteExpiresAt: true,
    },
  });
  return rows.map((row) => {
    const { role, scopes } = resolveRole(row);
    return {
      id: row.id,
      memberPatientId: row.memberPatientId,
      invitedEmail: row.invitedEmail,
      invitedName: row.invitedName,
      role,
      status: row.status as ProfileMemberStatus,
      scopes,
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      inviteExpiresAt: row.inviteExpiresAt
        ? row.inviteExpiresAt.toISOString()
        : null,
    };
  });
}

/** Normaliza e-mail para uso em queries de convite. */
export { normalizeEmail };
