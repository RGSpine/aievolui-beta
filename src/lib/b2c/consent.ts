import "server-only";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  CONSENT_DOCUMENT_VERSION,
  CONSENT_REQUIRED_ERROR,
  buildConsentState,
  missingAiRecordConsents,
  missingIntakeConsents,
  missingManualRecordConsents,
  type ConsentPurpose,
  type ConsentState,
} from "@/lib/b2c/consent-rules";

/**
 * Consentimento de dados sensíveis no fluxo B2C (LGPD art. 11, I).
 *
 * No fluxo B2B o profissional é controlador e a base legal é a tutela da saúde
 * (art. 11, II, "f"). No B2C o paciente se cadastra sozinho: aqui a AI.Evolui é
 * CONTROLADORA de dado sensível e o art. 11 exige consentimento *específico e
 * destacado*, por finalidade, revogável.
 *
 * Este módulo só faz I/O. As regras (quais finalidades, quando bloquear,
 * quando pedir de novo) vivem em `consent-rules.ts`, testáveis sem banco.
 */

export * from "@/lib/b2c/consent-rules";

/** Estado de consentimento do paciente na versão vigente do texto. */
export async function getConsentState(patientId: string): Promise<ConsentState> {
  const rows = await prisma.patientConsent.findMany({
    where: { patientId, documentVersion: CONSENT_DOCUMENT_VERSION },
    select: { purpose: true, grantedAt: true, revokedAt: true },
    orderBy: { grantedAt: "desc" },
  });
  return buildConsentState(rows);
}

export async function hasActiveConsent(
  patientId: string,
  purpose: ConsentPurpose,
): Promise<boolean> {
  const row = await prisma.patientConsent.findFirst({
    where: {
      patientId,
      purpose,
      documentVersion: CONSENT_DOCUMENT_VERSION,
      revokedAt: null,
    },
    select: { id: true },
    orderBy: { grantedAt: "desc" },
  });
  return Boolean(row);
}

/** Contexto técnico da manifestação (prova de quando/onde foi dada). */
async function requestContext(): Promise<{ ipAddress: string | null; userAgent: string | null }> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    const ip = forwarded || h.get("x-real-ip")?.trim() || null;
    const ua = h.get("user-agent")?.slice(0, 400) ?? null;
    return { ipAddress: ip, userAgent: ua };
  } catch {
    // Fora de request scope (ex.: job em background): registra sem o contexto.
    return { ipAddress: null, userAgent: null };
  }
}

/**
 * Grava a concessão de UMA finalidade. Idempotente: se já existe consentimento
 * ativo na versão vigente, não duplica a linha.
 */
export async function grantConsent(params: {
  patientId: string;
  purpose: ConsentPurpose;
  healthProfileId?: string | null;
  guardianNote?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { patientId, purpose } = params;

  if (await hasActiveConsent(patientId, purpose)) return { ok: true };

  const ctx = await requestContext();
  await prisma.patientConsent.create({
    data: {
      patientId,
      purpose,
      documentVersion: CONSENT_DOCUMENT_VERSION,
      healthProfileId: params.healthProfileId ?? null,
      guardianNote: params.guardianNote?.slice(0, 200) ?? null,
      ...ctx,
    },
  });
  return { ok: true };
}

/**
 * Revoga uma finalidade.
 *
 * Escolha consciente: revogar **para o tratamento futuro**. Os dados clínicos
 * já registrados NÃO são apagados — a guarda do prontuário é obrigação legal
 * (art. 16, I) e apagar registro clínico por conta própria criaria risco maior.
 * O que a revogação faz é impedir novo processamento de IA a partir daí.
 */
export async function revokeConsent(
  patientId: string,
  purpose: ConsentPurpose,
): Promise<{ ok: true; revoked: number }> {
  const result = await prisma.patientConsent.updateMany({
    where: {
      patientId,
      purpose,
      documentVersion: CONSENT_DOCUMENT_VERSION,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
  return { ok: true, revoked: result.count };
}

/**
 * Titular (`Patient.id`) de um perfil de saúde.
 *
 * O consentimento é do TITULAR, não de quem está falando. Num perfil familiar,
 * o `subjectKey` do WhatsApp pode ser um membro convidado; quem responde pelo
 * dado sensível é o paciente dono do perfil.
 */
export async function resolveProfileConsentOwner(
  healthProfileId: string,
): Promise<string | null> {
  const profile = await prisma.healthProfile.findUnique({
    where: { id: healthProfileId },
    select: { patientId: true },
  });
  return profile?.patientId ?? null;
}

/**
 * Guarda de servidor: devolve o erro padrão se faltar consentimento, ou `null`
 * se está tudo autorizado.
 *
 * Uso em cada ponto que grava dado sensível:
 * ```ts
 * const guard = await requireConsentFor(patientId, "manual");
 * if (guard) return { success: false, error: guard };
 * ```
 *
 * Esta é a defesa em profundidade: o bloqueio visual do `ConsentGate` é a UX,
 * esta é a garantia. Deve estar em TODA entrada de dado de saúde.
 */
export async function requireConsentFor(
  patientId: string,
  kind: "manual" | "ai" | "intake",
): Promise<string | null> {
  const state = await getConsentState(patientId);
  const missing =
    kind === "manual"
      ? missingManualRecordConsents(state.statuses)
      : kind === "ai"
        ? missingAiRecordConsents(state.statuses)
        : missingIntakeConsents(state.statuses);
  return missing.length > 0 ? CONSENT_REQUIRED_ERROR : null;
}
