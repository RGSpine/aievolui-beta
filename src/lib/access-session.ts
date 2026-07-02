import { prisma } from "@/lib/prisma";
import { isPlatformOwnerEmail } from "@/lib/plan-limits";
import { normalizePlanTier } from "@/lib/plan-tier";

export const ACCESS_SESSION_COOKIE = "aievolui_device_id";
/** Dispositivo registrado permanece válido — evita logout ao fechar aba/PWA. */
export const ACCESS_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ACCESS_SESSION_HEARTBEAT_MS = 2 * 60 * 1000;

export type AccessPlatform = "web" | "mobile" | "desktop";

export type AccessSessionRegisterResult =
  | { ok: true; sessionId: string; maxSessions: number; activeSessions: number }
  | { ok: false; reason: "limit_exceeded"; maxSessions: number; activeSessions: number }
  | { ok: false; reason: "invalid_device" | "user_not_found" };

function sessionCutoff(): Date {
  return new Date(Date.now() - ACCESS_SESSION_TTL_MS);
}

export function getMaxConcurrentSessionsForPlan(
  plan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean,
): number {
  if (isPlatformOwnerEmail(email)) return Number.POSITIVE_INFINITY;
  if (isInfluencer) return Number.POSITIVE_INFINITY;
  const tier = normalizePlanTier(plan);
  if (tier === "CONSULTORIO") return 3;
  if (tier === "CLINICA") return 6;
  return 1;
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
    select: { id: true, plan: true, email: true, isInfluencer: true },
  });
  if (!user) return { ok: false, reason: "user_not_found" };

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

  return {
    ok: true,
    sessionId: created.id,
    maxSessions,
    activeSessions: activeSessions + 1,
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

  await prisma.userAccessSession.update({
    where: { id: existing.id },
    data: { lastSeenAt: new Date() },
  });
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
