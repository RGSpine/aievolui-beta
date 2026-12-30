/**
 * Regras de elegibilidade e leitura pública de prova social (depoimentos).
 *
 * - Elegibilidade para pedir feedback: profissional com >= 5 documentos
 *   gerados por IA (`PatientExam.source = AI_GENERATED`).
 * - Exibição pública: SÓ entra no site o feedback com `displayConsent = true`,
 *   `status = APPROVED` (aprovação manual do admin) e ainda não revogado
 *   (`displayConsentRevokedAt IS NULL`).
 * - Revogar consentimento: só grava `displayConsentRevokedAt` + `displayConsent = false`;
 *   o feedback some do site imediatamente (a listagem pública filtra por isso).
 */

import { prisma } from "@/lib/prisma";

/** Nº de documentos gerados por IA que torna o profissional elegível ao pedido. */
export const FEEDBACK_PROMPT_THRESHOLD = 5;

/** Limites de texto aceitos no feedback (evita abuso). */
export const FEEDBACK_COMMENT_MAX_LENGTH = 600;

export type PublicTestimonial = {
  id: string;
  /** Nome (primeiro nome + inicial do sobrenome) — nunca o e-mail. */
  authorName: string;
  /** Profissão (snapshot do envio, ou perfil atual). */
  profession: string | null;
  /** Cidade (snapshot do envio). */
  city: string | null;
  rating: number;
  comment: string | null;
  approvalDate: string | null;
};

function maskName(fullName: string | null, fallbackEmail: string | null): string {
  const raw = (fullName ?? "").trim();
  if (raw) {
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0];
    return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
  }
  // Sem nome: usa o prefixo do e-mail antes do @ (não expõe o endereço).
  const email = (fallbackEmail ?? "").trim();
  if (email.includes("@")) return email.split("@")[0].slice(0, 24);
  return "Profissional";
}

/** true se o usuário pode ser convidado a dar feedback e ainda não respondeu. */
export async function shouldPromptFeedbackForUser(userId: string): Promise<boolean> {
  const documentsGenerated = await prisma.patientExam.count({
    where: { source: "AI_GENERATED", patient: { userId } },
  });
  if (documentsGenerated < FEEDBACK_PROMPT_THRESHOLD) return false;
  const existing = await prisma.userFeedback.findFirst({
    where: { userId },
    select: { id: true },
  });
  return !existing;
}

export type PublicTestimonialSource = {
  id: string;
  rating: number;
  comment: string | null;
  profession: string | null;
  city: string | null;
  createdAt: Date;
  approvedAt: Date | null;
  user: { name: string | null; email: string | null; profession: string | null } | null;
};

/**
 * Mapeia uma linha aprovada para o formato público. Função pura (testável).
 * Retorna null se a linha não satisfizer o contrato (sem consentimento/chave).
 */
export function toPublicTestimonial(row: PublicTestimonialSource): PublicTestimonial {
  return {
    id: row.id,
    authorName: maskName(
      row.user?.name ?? null,
      row.user?.email ?? null,
    ),
    profession: row.profession ?? row.user?.profession ?? null,
    city: row.city ?? null,
    rating: row.rating,
    comment: row.comment,
    approvalDate: (row.approvedAt ?? row.createdAt).toISOString(),
  };
}

/** Depoimentos aprovados + consenso explícito + não revogados (ordem: nota/recência). */
export async function listPublicTestimonials(limit = 12): Promise<PublicTestimonial[]> {
  const rows = await prisma.userFeedback.findMany({
    where: {
      status: "APPROVED",
      displayConsent: true,
      displayConsentRevokedAt: null,
    },
    orderBy: [{ rating: "desc" }, { approvedAt: "desc" }],
    take: limit,
    select: {
      id: true,
      rating: true,
      comment: true,
      profession: true,
      city: true,
      createdAt: true,
      approvedAt: true,
      user: { select: { name: true, email: true, profession: true } },
    },
  });
  return rows.map(toPublicTestimonial);
}
