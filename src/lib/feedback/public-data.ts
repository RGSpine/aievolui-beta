/**
 * Leitura pública do bloco de prova social do site.
 *
 * Retorna `null` quando NÃO há dados aprovados o suficiente — nesse caso a
 * seção NÃO é renderizada (sem placeholders). Se não há depoimentos aprovados,
 * a seção não aparece (mesmo que existam números) para não expor métricas
 * frias de um produto ainda sem "voz".
 */

import { prisma } from "@/lib/prisma";
import { getPlatformUsageMetrics, toPublicProofStats, type PublicProofStats } from "@/lib/analytics/platform-metrics";
import { listPublicTestimonials, type PublicTestimonial } from "@/lib/feedback/social-proof";

export type PublicSocialProof = {
  stats: PublicProofStats;
  testimonials: PublicTestimonial[];
};

export async function getPublicSocialProof(): Promise<PublicSocialProof | null> {
  // Banco indisponível/vazio nunca pode derrubar a home: sem prova social, a
  // seção simplesmente não é renderizada (fail-closed silencioso).
  let testimonials: PublicTestimonial[] = [];
  try {
    testimonials = await listPublicTestimonials();
  } catch {
    return null;
  }
  if (testimonials.length === 0) return null;

  let stats: PublicProofStats | null = null;
  try {
    stats = toPublicProofStats(await getPlatformUsageMetrics());
  } catch {
    stats = null;
  }
  if (!stats) return null;

  return { stats, testimonials };
}

/**
 * Números para o painel admin (sempre disponíveis para admin — não depende de
 * depoimentos aprovados).
 */
export async function getAdminSocialProofView(): Promise<{
  metrics: Awaited<ReturnType<typeof getPlatformUsageMetrics>>;
  pendingCount: number;
  approvedCount: number;
  revokedCount: number;
}> {
  const [metrics, pendingCount, approvedCount, revokedCount] = await Promise.all([
    getPlatformUsageMetrics(),
    prisma.userFeedback.count({ where: { status: "PENDING" } }),
    prisma.userFeedback.count({
      where: { status: "APPROVED", displayConsent: true, displayConsentRevokedAt: null },
    }),
    prisma.userFeedback.count({ where: { displayConsentRevokedAt: { not: null } } }),
  ]);
  return { metrics, pendingCount, approvedCount, revokedCount };
}
