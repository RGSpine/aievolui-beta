import { prisma } from "@/lib/prisma";
import {
  generateLinkCode,
  hashLinkCode,
  LINK_CODE_TTL_MS,
  normalizeLinkCode,
} from "@/lib/channels/whatsapp/link-code";
import { normalizePhoneE164 } from "@/lib/channels/whatsapp/signature";
import {
  enforceRateLimit,
  WHATSAPP_LINK_ATTEMPT_RATE_LIMIT,
  WHATSAPP_LINK_CODE_RATE_LIMIT,
} from "@/lib/rate-limit";

/**
 * Vínculo WhatsApp (Onda 2).
 *
 * Fluxo de produto: cadastro no app → app gera código curto → pessoa manda
 * `vincular ABCD-1234` no WhatsApp → telefone passa a apontar para a conta.
 */

export type LinkCodeResult =
  | {
      success: true;
      code: string;
      expiresAt: string;
      waLink: string | null;
    }
  | { success: false; error: string };

export async function createWhatsappLinkCode(params: {
  authUserId: string;
  email: string;
  role?: "family" | "pro";
}): Promise<LinkCodeResult> {
  const rl = await enforceRateLimit(
    `whatsapp:link-code:${params.email}`,
    WHATSAPP_LINK_CODE_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return {
      success: false,
      error: `Muitos códigos gerados. Tente novamente em ${Math.ceil(rl.resetIn / 60)} min.`,
    };
  }

  const role = params.role === "pro" ? "pro" : "family";
  const code = generateLinkCode();
  const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS);

  await prisma.whatsAppLinkCode.create({
    data: {
      codeHash: hashLinkCode(code),
      authUserId: params.authUserId,
      role,
      expiresAt,
    },
  });

  return {
    success: true,
    code,
    expiresAt: expiresAt.toISOString(),
    waLink: buildWhatsappLink(`vincular ${code}`),
  };
}

/** `wa.me` do número Família configurado; `null` quando não há env. */
export function buildWhatsappLink(text: string): string | null {
  const raw =
    process.env.WHATSAPP_FAMILY_PHONE_NUMBER_ID?.trim() ||
    process.env.WHATSAPP_PUBLIC_NUMBER?.trim();
  if (!raw) return null;
  const phone = normalizePhoneE164(raw);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export type ConsumeLinkCodeResult =
  | { ok: true; authUserId: string; role: "family" | "pro" }
  | { ok: false; error: string };

export async function consumeWhatsappLinkCode(params: {
  code: string;
  phoneE164: string;
}): Promise<ConsumeLinkCodeResult> {
  const normalized = normalizeLinkCode(params.code);
  if (!normalized) {
    return { ok: false, error: "Código inválido. Use 8 letras/números." };
  }

  const rl = await enforceRateLimit(
    `whatsapp:link-attempt:${params.phoneE164}`,
    WHATSAPP_LINK_ATTEMPT_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Muitas tentativas. Aguarde ${Math.ceil(rl.resetIn / 60)} min.`,
    };
  }

  const row = await prisma.whatsAppLinkCode.findUnique({
    where: { codeHash: hashLinkCode(normalized) },
    select: {
      id: true,
      authUserId: true,
      role: true,
      expiresAt: true,
      consumedAt: true,
    },
  });

  if (!row || row.consumedAt || row.expiresAt.getTime() < Date.now()) {
    return {
      ok: false,
      error: "Código expirado ou já usado. Gere outro no app.",
    };
  }

  const role = row.role === "pro" ? "pro" : "family";

  await prisma.$transaction([
    prisma.whatsAppLinkCode.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    }),
    prisma.whatsAppIdentity.upsert({
      where: { phoneE164: params.phoneE164 },
      create: {
        phoneE164: params.phoneE164,
        authUserId: row.authUserId,
        role,
        status: "ACTIVE",
        linkedAt: new Date(),
      },
      update: {
        authUserId: row.authUserId,
        role,
        status: "ACTIVE",
        linkedAt: new Date(),
        revokedAt: null,
      },
    }),
  ]);

  return { ok: true, authUserId: row.authUserId, role };
}

export async function revokeWhatsappIdentity(authUserId: string): Promise<void> {
  await prisma.whatsAppIdentity.updateMany({
    where: { authUserId, status: "ACTIVE" },
    data: { status: "REVOKED", revokedAt: new Date() },
  });
}

export async function getWhatsappIdentityForUser(authUserId: string) {
  return prisma.whatsAppIdentity.findFirst({
    where: { authUserId, status: "ACTIVE" },
    select: { phoneE164: true, role: true, linkedAt: true },
    orderBy: { linkedAt: "desc" },
  });
}
