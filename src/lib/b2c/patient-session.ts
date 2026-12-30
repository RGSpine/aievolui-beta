import type { User as AuthUser } from "@supabase/supabase-js";
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sanitizeText } from "@/lib/sanitize";
import { readActiveHealthProfileCookie } from "@/lib/b2c/active-profile-server";
import {
  listAccessibleProfiles,
  resolveProfileAccess,
  type ProfileMemberRole,
  type ProfileScope,
} from "@/lib/b2c/profile-access";
import { decideProfileScope } from "@/lib/b2c/profile-access/scope-decision";

export type B2cHealthProfileSummary = {
  id: string;
  name: string;
  relationship: string | null;
  dateOfBirth: Date | null;
  isPrimary: boolean;
  /** OWNER quando o perfil é do próprio paciente; demais papéis vêm de convite. */
  role?: ProfileMemberRole;
  isOwner?: boolean;
  ownerName?: string | null;
};

export type B2cPatientContext = {
  authUserId: string;
  email: string | null;
  patientId: string;
  patientName: string;
  phone: string | null;
  dateOfBirth: Date | null;
  healthProfileId: string;
  activeProfile: B2cHealthProfileSummary;
  profiles: B2cHealthProfileSummary[];
  profileComplete: boolean;
};

function metadataName(authUser: AuthUser): string {
  const metadata = authUser.user_metadata ?? {};
  const raw =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    authUser.email?.split("@")[0] ||
    "Paciente";
  return sanitizeText(raw).slice(0, 200) || "Paciente";
}

async function ensurePrimaryProfile(patient: {
  id: string;
  name: string;
  dateOfBirth: Date | null;
}): Promise<B2cHealthProfileSummary> {
  let profile = await prisma.healthProfile.findFirst({
    where: { patientId: patient.id, isPrimary: true },
    select: {
      id: true,
      name: true,
      relationship: true,
      dateOfBirth: true,
      isPrimary: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (!profile) {
    const anyProfile = await prisma.healthProfile.findFirst({
      where: { patientId: patient.id },
      select: {
        id: true,
        name: true,
        relationship: true,
        dateOfBirth: true,
        isPrimary: true,
      },
      orderBy: { createdAt: "asc" },
    });
    if (anyProfile) {
      profile = await prisma.healthProfile.update({
        where: { id: anyProfile.id },
        data: { isPrimary: true },
        select: {
          id: true,
          name: true,
          relationship: true,
          dateOfBirth: true,
          isPrimary: true,
        },
      });
    } else {
      profile = await prisma.healthProfile.create({
        data: {
          patientId: patient.id,
          name: patient.name,
          relationship: "self",
          dateOfBirth: patient.dateOfBirth,
          isPrimary: true,
        },
        select: {
          id: true,
          name: true,
          relationship: true,
          dateOfBirth: true,
          isPrimary: true,
        },
      });
    }
  }

  return profile;
}

/**
 * Garante Patient B2C + HealthProfile primário e resolve o perfil ativo
 * (cookie ou titular).
 */
export async function ensureB2cPatientAndPrimaryProfile(
  authUser: AuthUser,
  preferredProfileId?: string | null,
): Promise<B2cPatientContext> {
  const name = metadataName(authUser);
  const email = authUser.email?.toLowerCase() ?? null;

  let patient = await prisma.patient.findUnique({
    where: { authUserId: authUser.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      dateOfBirth: true,
    },
  });

  if (!patient) {
    try {
      patient = await prisma.patient.create({
        data: {
          authUserId: authUser.id,
          name,
          email,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          dateOfBirth: true,
        },
      });
    } catch {
      patient = await prisma.patient.findUnique({
        where: { authUserId: authUser.id },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          dateOfBirth: true,
        },
      });
      if (!patient) throw new Error("Falha ao criar perfil de paciente.");
    }
  }

  const primary = await ensurePrimaryProfile(patient);
  const accessible = await listAccessibleProfiles(patient.id);
  const profiles: B2cHealthProfileSummary[] = accessible.map((profile) => ({
    id: profile.id,
    name: profile.name,
    relationship: profile.relationship,
    dateOfBirth: profile.dateOfBirth,
    isPrimary: profile.isPrimary,
    role: profile.role,
    isOwner: profile.isOwner,
    ownerName: profile.ownerName ?? null,
  }));

  const cookieId = await readActiveHealthProfileCookie();
  const headerId = await readHealthProfileHeader();
  const chosenId = preferredProfileId?.trim() || cookieId || headerId;
  const active =
    profiles.find((profile) => profile.id === chosenId) ??
    profiles.find((profile) => profile.isPrimary && profile.isOwner) ??
    profiles.find((profile) => profile.isOwner) ??
    profiles[0] ??
    {
      id: primary.id,
      name: primary.name,
      relationship: primary.relationship,
      dateOfBirth: primary.dateOfBirth,
      isPrimary: primary.isPrimary,
      role: "OWNER" as ProfileMemberRole,
      isOwner: true,
      ownerName: null,
    };

  const profileComplete = Boolean(
    patient.phone?.trim() && patient.dateOfBirth,
  );

  return {
    authUserId: authUser.id,
    email: patient.email ?? email,
    patientId: patient.id,
    patientName: patient.name,
    phone: patient.phone,
    dateOfBirth: patient.dateOfBirth,
    healthProfileId: active.id,
    activeProfile: active,
    profiles,
    profileComplete,
  };
}

/**
 * Paciente marketplace já existente. Não cria ficha: um login profissional
 * que só abre a vitrine continua como visitante.
 */
export async function getExistingB2cPatientViewer(): Promise<{
  patientId: string;
} | null> {
  const authUser = await getB2cAuthUser();
  if (!authUser) return null;
  const patient = await prisma.patient.findUnique({
    where: { authUserId: authUser.id },
    select: { id: true },
  });
  if (!patient) return null;
  return { patientId: patient.id };
}

async function getCookieB2cAuthUser(): Promise<AuthUser | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

function bearerToken(authorization: string | null): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  const token = match?.[1]?.trim() ?? "";
  return token.length > 0 ? token : null;
}

async function getBearerB2cAuthUser(): Promise<AuthUser | null> {
  let authorization: string | null = null;
  try {
    authorization = (await headers()).get("authorization");
  } catch {
    return null;
  }
  const token = bearerToken(authorization);
  if (!token) return null;

  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

async function readHealthProfileHeader(): Promise<string | null> {
  try {
    return (await headers()).get("x-health-profile-id")?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Cookie da web tem prioridade. Sem cookie, o app usa Bearer
 * e o perfil ativo em `x-health-profile-id`.
 */
export async function getB2cAuthUser(): Promise<AuthUser | null> {
  const cookieUser = await getCookieB2cAuthUser();
  if (cookieUser) return cookieUser;
  return getBearerB2cAuthUser();
}

export async function requireB2cPatientContext(options?: {
  healthProfileId?: string | null;
  /** Escopo exigido no perfil (além de VIEW implícito). */
  scope?: ProfileScope;
}): Promise<
  | { ok: true; ctx: B2cPatientContext }
  | { ok: false; error: string; status: 401 | 403 }
> {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    return { ok: false, error: "Faça login para continuar.", status: 401 };
  }
  const ctx = await ensureB2cPatientAndPrimaryProfile(
    authUser,
    options?.healthProfileId,
  );
  if (
    options?.healthProfileId &&
    !ctx.profiles.some((profile) => profile.id === options.healthProfileId)
  ) {
    return {
      ok: false,
      error: "Perfil de saúde não encontrado nesta conta.",
      status: 403,
    };
  }
  // Escopo validado SEMPRE sobre o perfil efetivo — inclusive quando o perfil
  // ativo veio do cookie/header (sem `options.healthProfileId`). Antes o
  // `scope` só era checado junto com `healthProfileId` explícito, deixando um
  // VIEWER passar em actions que dependem do perfil ativo.
  if (options?.scope) {
    const targetProfileId = options.healthProfileId ?? ctx.healthProfileId;
    const access = await resolveProfileAccess(ctx.patientId, targetProfileId);
    const decision = decideProfileScope(options.scope, access);
    if (!decision.ok) {
      return { ok: false, error: decision.error, status: decision.status };
    }
  }
  return { ok: true, ctx };
}
