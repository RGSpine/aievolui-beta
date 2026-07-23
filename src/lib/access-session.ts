import { prisma } from "@/lib/prisma";
import { isPlatformOwnerEmail } from "@/lib/plan-limits";
import { isIncompletePlan, normalizePlanTier } from "@/lib/plan-tier";

export const ACCESS_SESSION_COOKIE = "aievolui_device_id";
/** Dispositivo registrado permanece válido — evita logout ao fechar aba/PWA. */
export const ACCESS_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ACCESS_SESSION_HEARTBEAT_MS = 2 * 60 * 1000;

export type AccessPlatform = "web" | "mobile" | "desktop";

export type AccessSessionRegisterResult =
  | { ok: true; sessionId: string; maxSessions: number; activeSessions: number }
  | {
      ok: false;
      reason: "limit_exceeded" | "checkout_required" | "invalid_device" | "user_not_found";
      maxSessions?: number;
      activeSessions?: number;
    };

function sessionCutoff(): Date {
  return new Date(Date.now() - ACCESS_SESSION_TTL_MS);
}

/**
 * Limites de acesso simultâneo por plano comercial.
 * CONSULTORIO = 3 · CLINICA = 6 · individuais (BASICO/PROFISSIONAL/PREMIUM) = 1
 * NONE/PENDING/incompleto: sem produto (login redireciona a /dashboard/planos).
 */
export function getMaxConcurrentSessionsForPlan(
  plan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean,
): number {
  if (isPlatformOwnerEmail(email)) return Number.POSITIVE_INFINITY;
  if (isInfluencer) return Number.POSITIVE_INFINITY;
  if (isIncompletePlan(plan)) {
    // Sem plano pago: não aplica teto de "1 individual" (evita falso positivo).
    // O fluxo de login redireciona a /dashboard/planos sem claim de produto.
    return Number.POSITIVE_INFINITY;
  }
  const tier = normalizePlanTier(plan);
  if (!tier) return Number.POSITIVE_INFINITY;
  if (tier === "CONSULTORIO") return 3;
  if (tier === "CLINICA") return 6;
  return 1;
}

export function accessLimitExceededMessage(maxSessions: number): string {
  if (maxSessions === 1) {
    return "Esta conta já está em uso em outro dispositivo. Os planos individuais permitem apenas 1 acesso simultâneo.";
  }
  if (maxSessions === 3) {
    return "Limite de 3 acessos simultâneos do plano Consultório atingido. Encerre a sessão em outro dispositivo e tente novamente.";
  }
  if (maxSessions === 6) {
    return "Limite de 6 acessos simultâneos do plano Clínica atingido. Encerre a sessão em outro dispositivo e tente novamente.";
  }
  return `Limite de ${maxSessions} acessos simultâneos atingido. Encerre a sessão em outro dispositivo e tente novamente.`;
}

export function detectAccessPlatform(userAgent: string | null | undefined): AccessPlatform {
  const ua = (userAgent ?? "").toLowerCase();
  if (/aievolui|expo|react-native|okhttp|dart\/|cfnetwork\//.test(ua)) return "mobile";
  if (/electron|tauri|desktop/.test(ua)) return "desktop";
  if (/mobile|android|iphone|ipad|ipod/.test(ua)) return "mobile";
  return "web";
}

export function buildDeviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  if (/iphone/i.test(ua)) return "iPhone";
  if (/ipad/i.test(ua)) return "iPad";
  if (/android/i.test(ua)) return "Android";
  if (/mac os x/i.test(ua)) return "Mac";
  if (/windows/i.test(ua)) return "Windows";
  if (/linux/i.test(ua)) return "Linux";
  return "Navegador";
}

async function countActiveSessions(userId: string): Promise<number> {
  const cutoff = sessionCutoff();
  return prisma.userAccessSession.count({
    where: { userId, lastSeenAt: { gte: cutoff } },
  });
}

async function pruneStaleSessions(userId: string): Promise<void> {
  const cutoff = sessionCutoff();
  await prisma.userAccessSession.deleteMany({
    where: { userId, lastSeenAt: { lt: cutoff } },
  });
}

/**
 * Garante no máximo `maxSessions` ativas, sempre preservando `keepSessionId`.
 * Remove sessões excedentes (ex.: leftover de quando o limite era ilimitado).
 */
async function enforceSessionCap(
  userId: string,
  keepSessionId: string,
  maxSessions: number,
): Promise<number> {
  if (!Number.isFinite(maxSessions)) {
    return countActiveSessions(userId);
  }

  const cutoff = sessionCutoff();
  const sessions = await prisma.userAccessSession.findMany({
    where: { userId, lastSeenAt: { gte: cutoff } },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true },
  });

  if (sessions.length <= maxSessions) return sessions.length;

  const keep = new Set<string>([keepSessionId]);
  for (const session of sessions) {
    if (keep.size >= maxSessions) break;
    keep.add(session.id);
  }

  const dropIds = sessions.filter((s) => !keep.has(s.id)).map((s) => s.id);
  if (dropIds.length > 0) {
    await prisma.userAccessSession.deleteMany({ where: { id: { in: dropIds } } });
  }
  return keep.size;
}

export async function registerAccessSession(input: {
  userId: string;
  deviceId: string;
  userAgent?: string | null;
  platform?: AccessPlatform;
  /** No login: assume o slot (planos individuais = 1 dispositivo, desconecta os outros). */
  claimSlot?: boolean;
}): Promise<AccessSessionRegisterResult> {
  const deviceId = input.deviceId.trim();
  if (!deviceId || deviceId.length > 128) {
    return { ok: false, reason: "invalid_device" };
  }

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      plan: true,
      email: true,
      isInfluencer: true,
      stripeSubscriptionId: true,
      basicoCheckoutRequired: true,
    },
  });
  if (!user) return { ok: false, reason: "user_not_found" };

  // Sem plano pago: não ocupa slot de produto (login deve ir a /dashboard/planos).
  if (
    input.claimSlot &&
    !user.isInfluencer &&
    !user.stripeSubscriptionId &&
    isIncompletePlan(user.plan)
  ) {
    return { ok: false, reason: "checkout_required", maxSessions: 0, activeSessions: 0 };
  }

  await pruneStaleSessions(user.id);

  const maxSessions = getMaxConcurrentSessionsForPlan(user.plan, user.email, user.isInfluencer);
  const platform = input.platform ?? detectAccessPlatform(input.userAgent);
  const deviceLabel = buildDeviceLabel(input.userAgent);

  const existing = await prisma.userAccessSession.findUnique({
    where: { userId_deviceId: { userId: user.id, deviceId } },
  });

  if (existing) {
    const updated = await prisma.userAccessSession.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date(), platform, deviceLabel },
    });

    if (input.claimSlot && maxSessions === 1) {
      // Plano individual: login assume o único slot e desconecta os demais.
      await prisma.userAccessSession.deleteMany({
        where: { userId: user.id, id: { not: updated.id } },
      });
    } else {
      // Remove leftover acima do limite (ex.: período em que o dono era ilimitado).
      await enforceSessionCap(user.id, updated.id, maxSessions);
    }

    const activeSessions = await countActiveSessions(user.id);
    return { ok: true, sessionId: updated.id, maxSessions, activeSessions };
  }

  const activeSessions = await countActiveSessions(user.id);
  if (Number.isFinite(maxSessions) && activeSessions >= maxSessions) {
    if (input.claimSlot && maxSessions === 1) {
      await prisma.userAccessSession.deleteMany({ where: { userId: user.id } });
    } else {
      return { ok: false, reason: "limit_exceeded", maxSessions, activeSessions };
    }
  }

  const created = await prisma.userAccessSession.create({
    data: {
      userId: user.id,
      deviceId,
      platform,
      deviceLabel,
      lastSeenAt: new Date(),
    },
  });

  const capped = await enforceSessionCap(user.id, created.id, maxSessions);

  return {
    ok: true,
    sessionId: created.id,
    maxSessions,
    activeSessions: capped,
  };
}

export async function touchAccessSession(input: {
  userId: string;
  deviceId: string;
}): Promise<boolean> {
  const deviceId = input.deviceId.trim();
  if (!deviceId) return false;

  await pruneStaleSessions(input.userId);

  const existing = await prisma.userAccessSession.findUnique({
    where: { userId_deviceId: { userId: input.userId, deviceId } },
  });
  if (!existing) return false;

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { plan: true, email: true, isInfluencer: true },
  });
  if (!user) return false;

  const maxSessions = getMaxConcurrentSessionsForPlan(
    user.plan,
    user.email,
    user.isInfluencer,
  );

  await prisma.userAccessSession.update({
    where: { id: existing.id },
    data: { lastSeenAt: new Date() },
  });
  await enforceSessionCap(input.userId, existing.id, maxSessions);
  return true;
}

export async function releaseAccessSession(input: {
  userId: string;
  deviceId: string;
}): Promise<void> {
  const deviceId = input.deviceId.trim();
  if (!deviceId) return;
  await prisma.userAccessSession.deleteMany({
    where: { userId: input.userId, deviceId },
  });
}

export async function isAccessSessionActive(input: {
  userId: string;
  deviceId: string;
}): Promise<boolean> {
  const deviceId = input.deviceId.trim();
  if (!deviceId) return false;

  const cutoff = sessionCutoff();
  const session = await prisma.userAccessSession.findUnique({
    where: { userId_deviceId: { userId: input.userId, deviceId } },
    select: { lastSeenAt: true },
  });
  return Boolean(session && session.lastSeenAt >= cutoff);
}
