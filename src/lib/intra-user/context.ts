import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { verifyAdminPin } from "@/lib/intra-user/pin";
import { enforceRateLimit, INTRA_USER_PIN_RATE_LIMIT } from "@/lib/rate-limit";
import { normalizePlanTier, type PlanTier } from "@/lib/plan-tier";
import {
  DEFAULT_INTRA_USER_COLOR,
  INTRA_USER_COOKIE,
  maxIntraUsersForPlan,
  planSupportsIntraUsers,
} from "@/lib/intra-user/constants";
import type { ActiveIntraUser } from "@/lib/intra-user/patient-scope";

export interface Tenant {
  id: string;
  name: string | null;
  email: string | null;
  tier: PlanTier | null;
}

export interface IntraUserContext {
  tenantId: string;
  tenantName: string | null;
  tier: PlanTier | null;
  /** Plano de equipe (Consultório/Clínica) com seletor de perfil. */
  isClinica: boolean;
  maxIntraUsers: number;
  intraUserCount: number;
  /** Todos os perfis do Tenant (para o seletor). */
  profiles: ActiveIntraUser[];
  /** Perfil ativo resolvido (cookie ou único perfil). Null se ainda precisa selecionar. */
  activeIntraUser: ActiveIntraUser | null;
  /** True quando há múltiplos perfis e nenhum selecionado (força tela de seleção). */
  requiresProfileSelection: boolean;
}

function toActive(row: {
  id: string;
  name: string;
  color: string;
  role: "ADMIN" | "MEMBER";
  isOwner: boolean;
  pinHash?: string | null;
  canManagePatientServices?: boolean;
}): ActiveIntraUser {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    role: row.role,
    isOwner: row.isOwner,
    hasPin: row.role === "ADMIN" && Boolean(row.pinHash),
    canManagePatientServices:
      row.role === "ADMIN" ? true : row.canManagePatientServices !== false,
  };
}

async function tenantFromAuthUser(authUser: {
  id: string;
  email?: string | null;
}): Promise<Tenant | null> {
  const dbUser = await prisma.user.findFirst({
    where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
    select: { id: true, name: true, email: true, plan: true },
  });
  if (!dbUser) return null;

  return {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    tier: normalizePlanTier(dbUser.plan),
  };
}

/** Cookie da web primeiro. Sem cookie, o app nativo autentica com Bearer. */
export async function resolveTenant(): Promise<Tenant | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();
  if (!error && authUser) return tenantFromAuthUser(authUser);

  let authorization: string | null = null;
  try {
    authorization = (await headers()).get("authorization");
  } catch {
    return null;
  }
  const match = authorization ? /^Bearer\s+(.+)$/i.exec(authorization.trim()) : null;
  const token = match?.[1]?.trim() ?? "";
  if (!token) return null;

  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  const bearerClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error: bearerError } = await bearerClient.auth.getUser(token);
  if (bearerError || !data.user) return null;
  return tenantFromAuthUser(data.user);
}

/**
 * Garante que o Tenant tem um Intra User dono (ADMIN). Cria de forma lazy para
 * contas criadas antes da migração de backfill ou novos cadastros.
 *
 * Race-safe: índice único parcial (um owner por tenant) + re-fetch em P2002.
 */
export async function ensureOwnerIntraUser(
  tenantId: string,
  fallbackName?: string | null,
): Promise<ActiveIntraUser> {
  const existing = await prisma.intraUser.findFirst({
    where: { userId: tenantId, isOwner: true },
  });
  if (existing) return toActive(existing);

  try {
    const created = await prisma.intraUser.create({
      data: {
        userId: tenantId,
        name: (fallbackName ?? "").trim() || "Titular",
        color: DEFAULT_INTRA_USER_COLOR,
        role: "ADMIN",
        isOwner: true,
      },
    });
    return toActive(created);
  } catch (err) {
    // Só recupera race de unique constraint (outro request criou o dono em paralelo).
    // Outros erros (rede, validação, etc.) devem propagar sem mascarar.
    const isUniqueViolation =
      err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
    if (!isUniqueViolation) throw err;

    const raced = await prisma.intraUser.findFirst({
      where: { userId: tenantId, isOwner: true },
    });
    if (raced) return toActive(raced);
    throw err;
  }
}

async function activeFromIntraHeader(
  tenantId: string,
  profiles: Array<{
    id: string;
    name: string;
    color: string;
    role: "ADMIN" | "MEMBER";
    isOwner: boolean;
    pinHash: string | null;
    canManagePatientServices: boolean;
  }>,
): Promise<ActiveIntraUser | null> {
  let headerId: string | null = null;
  let pin = "";
  try {
    const h = await headers();
    headerId = h.get("x-intra-user-id")?.trim() || null;
    pin = h.get("x-intra-user-pin")?.trim() ?? "";
  } catch {
    return null;
  }
  if (!headerId) return null;
  const match = profiles.find((profile) => profile.id === headerId);
  if (!match) return null;
  if (match.role === "ADMIN") {
    if (!match.pinHash) return null;
    const ok = await verifyAdminPin(pin, match.pinHash);
    if (!ok) {
      const rl = await enforceRateLimit(
        `intra-pin:${tenantId}:${match.id}`,
        INTRA_USER_PIN_RATE_LIMIT,
      );
      if (!rl.allowed) return null;
      return null;
    }
  }
  return toActive(match);
}

/**
 * Contexto completo de Intra User para a sessão atual (Tenant + perfil ativo).
 * Retorna null se não autenticado.
 */
export async function getIntraUserContext(): Promise<IntraUserContext | null> {
  const tenant = await resolveTenant();
  if (!tenant) return null;

  const rows = await prisma.intraUser.findMany({
    where: { userId: tenant.id },
    orderBy: [{ isOwner: "desc" }, { createdAt: "asc" }],
  });

  // Bootstrap lazy do dono se ainda não existir nenhum perfil.
  let profiles = rows;
  if (profiles.length === 0) {
    await ensureOwnerIntraUser(tenant.id, tenant.name);
    // Re-query garante timestamps e campos idênticos ao que o banco retorna.
    profiles = await prisma.intraUser.findMany({
      where: { userId: tenant.id },
      orderBy: [{ isOwner: "desc" }, { createdAt: "asc" }],
    });
  }

  const isClinica = tenant.tier ? planSupportsIntraUsers(tenant.tier) : false;
  const cookieStore = await cookies();
  const cookieId = cookieStore.get(INTRA_USER_COOKIE)?.value ?? null;

  let active: ActiveIntraUser | null = null;
  if (cookieId) {
    const match = profiles.find((p) => p.id === cookieId);
    if (match) active = toActive(match);
  }

  if (!active) {
    active = await activeFromIntraHeader(tenant.id, profiles);
  }

  // Conta nova de equipe (só o titular): auto-seleciona para permitir
  // configurar Intra Users em Meu Perfil ANTES da tela «Quem está atendendo?».
  // Com 2+ perfis e sem cookie → exige seleção (ADMIN com PIN).
  if (!active && profiles.length === 1) {
    active = toActive(profiles[0]!);
  } else if (!active && !isClinica && profiles.length >= 1) {
    active = toActive(profiles[0]!);
  }

  const requiresProfileSelection =
    isClinica && profiles.length > 1 && !active;

  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    tier: tenant.tier,
    isClinica,
    maxIntraUsers: tenant.tier ? maxIntraUsersForPlan(tenant.tier) : 1,
    intraUserCount: profiles.length,
    profiles: profiles.map(toActive),
    activeIntraUser: active,
    requiresProfileSelection,
  };
}
