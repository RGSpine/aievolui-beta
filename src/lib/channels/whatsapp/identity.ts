import { prisma } from "@/lib/prisma";
import { normalizePhoneE164 } from "@/lib/channels/whatsapp/signature";

/**
 * Resolução de identidade telefone ↔ conta.
 *
 * Regra de produto: o cadastro acontece no app. O telefone só entra no
 * Command Bus depois de vinculado (status ACTIVE). Telefone desconhecido
 * recebe instrução de vínculo, nunca acesso a dados.
 */

export type WhatsappIdentityRecord = {
  id: string;
  phoneE164: string;
  authUserId: string;
  role: "family" | "pro";
  status: "INVITED" | "ACTIVE" | "REVOKED";
};

export type IdentityResolution =
  | {
      kind: "linked";
      identity: WhatsappIdentityRecord;
      patientId: string;
      patientName: string;
      /** Perfil `self` do titular; o app é quem troca de perfil. */
      primaryHealthProfileId: string | null;
    }
  | { kind: "unlinked"; phoneE164: string }
  | { kind: "invalid"; reason: string };

export async function resolveWhatsappIdentity(
  rawPhone: string,
): Promise<IdentityResolution> {
  const phoneE164 = normalizePhoneE164(rawPhone);
  if (!phoneE164) return { kind: "invalid", reason: "Telefone inválido." };

  const row = await prisma.whatsAppIdentity.findUnique({
    where: { phoneE164 },
    select: {
      id: true,
      phoneE164: true,
      authUserId: true,
      role: true,
      status: true,
      revokedAt: true,
    },
  });

  if (!row || row.status !== "ACTIVE" || row.revokedAt) {
    return { kind: "unlinked", phoneE164 };
  }

  const role: "family" | "pro" = row.role === "pro" ? "pro" : "family";
  const patient = await prisma.patient.findFirst({
    where: { user: { authUserId: row.authUserId } },
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });
  if (!patient) return { kind: "unlinked", phoneE164 };

  const primaryProfile = await prisma.healthProfile.findFirst({
    where: { patientId: patient.id, relationship: "self" },
    select: { id: true },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  });

  return {
    kind: "linked",
    identity: {
      id: row.id,
      phoneE164: row.phoneE164,
      authUserId: row.authUserId,
      role,
      status: "ACTIVE",
    },
    patientId: patient.id,
    patientName: patient.name,
    primaryHealthProfileId: primaryProfile?.id ?? null,
  };
}

/** Mensagem enviada quando o telefone ainda não está vinculado. */
export function buildLinkingInstruction(phoneE164: string): string {
  return [
    "Olá! Este número ainda não está vinculado a uma conta AI.Evolui.",
    "",
    "Para usar o assistente pelo WhatsApp:",
    "1. Entre no app e faça login (ou crie sua conta).",
    "2. Abra Mapa de Saúde → WhatsApp e gere seu código de vínculo.",
    `3. Volte aqui e envie: vincular SEU_CODIGO`,
    "",
    "Não pedimos senha nem dados clínicos por aqui.",
  ].join("\n");
}

export { normalizePhoneE164 };
