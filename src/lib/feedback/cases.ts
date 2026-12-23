/**
 * Case studies reais (authorized) — definições tipadas para `/cases/[slug]`.
 *
 * IMPORTANTE: não há casos fictícios nem placeholders visíveis em produção.
 * Cadastre aqui apenas casos REAIS, com autorização do profissional (guarde o
 * consentimento fora do repo — ex.: e-mail/termo assinado). Sem caso no slug
 * → 404 (o route handler/template devolve `notFound()`).
 */

export type CaseStudySection = {
  title: string;
  /** Parágrafo(s) simples. Sem strings de marketing inventadas. */
  paragraphs: string[];
};

export type CaseStudy = {
  slug: string;
  /** Título do caso (ex.: "Consultório de fisioterapia: de 2h de papel para 20 min"). */
  title: string;
  /** Nome/autorização: "Cooperativa X" ou profissional (se autorizado). */
  clientName: string;
  profession: string;
  city: string;
  /** Período real (ex.: "2026-Q3") e data de autorização do case. */
  period: string;
  authorizedAt: string; // ISO date — data em que a publicação foi autorizada
  /** Problema → Solução → Resultado */
  sections: {
    problem: CaseStudySection;
    solution: CaseStudySection;
    result: CaseStudySection;
  };
  /** Números reais do case (opcional; só se medidos). */
  metrics?: Array<{ label: string; value: string }>;
};

/**
 * Catálogo de casos reais. Vácio por decisão explícita: só adicione um item
 * depois de ter autorização registrada e dados verificados.
 */
export const CASE_STUDIES: CaseStudy[] = [];

export function getCaseStudyBySlug(slug: string): CaseStudy | null {
  return CASE_STUDIES.find((c) => c.slug === slug) ?? null;
}
