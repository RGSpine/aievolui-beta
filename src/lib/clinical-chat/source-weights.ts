/**
 * PESO DE FONTE — a ordem que a Ester deve respeitar ao responder.
 *
 * PROBLEMA QUE ISTO RESOLVE
 * Antes existia só um `rank` ordinal (T1..T8) usado para decidir qual bloco
 * cortar quando o orçamento aperta. Rank responde "quem fica", não "quanto vale".
 * A resposta precisa dos dois: ordem de corte E peso de confiança na hora de
 * resolver conflito e de modular o ranqueamento da busca (T3.5).
 *
 * ORDEM DEFINIDA PELO PRODUTO (do mais forte para o mais fraco):
 *   1. Consulta gravada / evolução / prontuário  — relato DIRETO do profissional
 *   2. Diretrizes, revisões sistemáticas, meta-análises — evidência de alto valor
 *   3. Laudos de exames
 *   4. Relatos do paciente
 *
 * TRÊS DECISÕES QUE NÃO SÃO ÓBVIAS
 *
 * (a) **Evidência acima de laudo, mas não acima do profissional.** Guideline vale
 *     mais do que a leitura de um laudo porque o laudo descreve UM exame enquanto
 *     a diretriz sintetiza a melhor evidência disponível para toda a condição. Mas
 *     nenhum dos dois sobrescreve o que o profissional viu e decidiu na consulta.
 *
 * (b) **Relato NÃO é o mais fraco por ser "ruído".** É o mais fraco como
 *     autoridade clínica, mas é o sinal mais NOVO — pode conter algo que não
 *     existia na consulta. Por isso ele nunca é descartado: ele dispara a
 *     comparação (ver `src/lib/clinical-chat/report-comparison.ts`).
 *
 * (c) **A consulta é modulada pela diarização.** Se `speakerMap.confidence` é
 *     baixa, não sabemos se a orientação foi do profissional ou do acompanhante;
 *     nesse caso a consulta vale menos que uma evolução assinada. Sem `speakerMap`
 *     (consultas antigas, antes do item 3), assume-se o peso cheio — não punir o
 *     passado por falta de metadado que não existia.
 */
import type { ContextTier } from "@/lib/clinical-chat/context-hierarchy";

/**
 * Faixas de peso. Os números são multiplicadores, não percentuais: o conflito
 * entre duas fontes é resolvido por `resolveSourceConflict`.
 */
export const SOURCE_WEIGHTS = {
  /** Prontuário/evolução assinada pelo profissional. */
  professionalRecord: 1.0,
  /** Consulta gravada, quando a autoria do turno está confiável. */
  consultationHighConfidence: 1.0,
  /** Consulta cuja diarização ficou ambígua — ainda é fala do profissional,
   *  mas pode ter trecho do acompanhante atribuído a ele. */
  consultationLowConfidence: 0.85,
  /** Diretriz clínica (practice guideline). */
  guideline: 0.95,
  /** Meta-análise. */
  metaAnalysis: 0.9,
  /** Revisão sistemática sem meta-análise. */
  systematicReview: 0.88,
  /** Laudo com conclusão textual legível (o que o laudo AFIRMA). */
  examReportWithConclusion: 0.8,
  /** Laudo só de imagem/OCR, sem conclusão escrita — precisa de interpretação. */
  examReportImagingOnly: 0.65,
  /** Relato do próprio paciente (ou acompanhante, em T5). */
  patientReport: 0.5,
  /** Métrica auto-declarada de check-in/wearable. */
  selfReportedMetric: 0.4,
  /** Histórico recuperado por busca: é uma janela do que já está acima, então
   *  herda peso um pouco abaixo do tipo de origem para não competir consigo. */
  retrievedHistory: 0.45,
  /** Conversa atual — não é dado clínico. */
  conversation: 0.1,
} as const;

export type SourceKind =
  | "professional_record"
  | "consultation"
  | "guideline"
  | "meta_analysis"
  | "systematic_review"
  | "exam_report"
  | "patient_report"
  | "self_reported_metric"
  | "retrieved_history"
  | "conversation";

/** Ordem canônica de autoridade (1 = mais forte). Instrumenta testes e UI. */
export const SOURCE_AUTHORITY_ORDER: readonly SourceKind[] = [
  "professional_record",
  "consultation",
  "guideline",
  "meta_analysis",
  "systematic_review",
  "exam_report",
  "patient_report",
  "self_reported_metric",
  "retrieved_history",
  "conversation",
] as const;

const KIND_TO_TIER: Record<SourceKind, ContextTier> = {
  professional_record: "T1_evolution",
  consultation: "T4_consultation",
  guideline: "T8_evidence",
  meta_analysis: "T8_evidence",
  systematic_review: "T8_evidence",
  exam_report: "T3_exams",
  patient_report: "T5_journal",
  self_reported_metric: "T6_daily",
  retrieved_history: "T3.5_retrieval",
  conversation: "T7_chat_history",
};

export function tierForSourceKind(kind: SourceKind): ContextTier {
  return KIND_TO_TIER[kind];
}

/* ------------------------------------------------------------------ */
/* Peso de evidência científica (Nível 3 dos docs)                    */
/* ------------------------------------------------------------------ */

/**
 * Classifica o `studyType` em uma das fontes de evidência reconhecidas.
 *
 * `studyType` vem do `pubtype` do PubMed (`studyTypeFromPubTypes`) ou do texto
 * livre de um provedor externo (Perplexity/Consensus). O matching é tolerante
 * porque o Perplexity devolve frases, não o enum do PubMed.
 *
 * Retorna `null` para o que NÃO é evidência de alto valor — case report, série
 * de casos, opinião, RCT isolado. A ausência de classificação não é erro: é a
 * informação de que aquela referência não pode ser âncora normativa.
 */
export function classifyEvidenceKind(
  studyType: string | null | undefined,
): "guideline" | "meta_analysis" | "systematic_review" | null {
  if (!studyType) return null;
  const s = studyType.toLowerCase();
  // Ordem importa: "systematic review and meta-analysis" é meta-análise.
  if (s.includes("meta-analysis") || s.includes("metaanalysis") || s.includes("meta analysis")) {
    return "meta_analysis";
  }
  // Guideline antes de "review": "practice guideline" nunca é revisão.
  if (s.includes("guideline") || s.includes("diretriz") || s.includes("consenso") || s.includes("consensus statement")) {
    return "guideline";
  }
  if (s.includes("systematic review") || s.includes("revisão sistemática") || s.includes("revisao sistematica")) {
    return "systematic_review";
  }
  return null;
}

export function weightForEvidenceKind(
  kind: "guideline" | "meta_analysis" | "systematic_review" | null,
): number {
  switch (kind) {
    case "guideline":
      return SOURCE_WEIGHTS.guideline;
    case "meta_analysis":
      return SOURCE_WEIGHTS.metaAnalysis;
    case "systematic_review":
      return SOURCE_WEIGHTS.systematicReview;
    default:
      return 0;
  }
}

/* ------------------------------------------------------------------ */
/* Peso por tier, com contexto                                        */
/* ------------------------------------------------------------------ */

export type SpeakerConfidence = "high" | "medium" | "low" | null | undefined;

/**
 * Peso do bloco de consulta gravada considerando a confiança da diarização.
 * `null`/`undefined` (consulta anterior ao item 3) → peso cheio.
 */
export function consultationWeight(confidence: SpeakerConfidence): number {
  if (confidence === "low") return SOURCE_WEIGHTS.consultationLowConfidence;
  return SOURCE_WEIGHTS.consultationHighConfidence;
}

/**
 * Peso base de cada tier, para quando não há detalhe por bloco.
 *
 * ATENÇÃO ao T8: o peso de literatura é o da MELHOR evidência possível
 * (guideline). Referência pior é rebaixada por `weightForCitation`. Um bloco T8
 * inteiro de case reports não deve valer 0.95 — quem monta o bloco passa a
 * média ponderada de `weightForCitation` como `evidenceOverride`.
 */
export function tierSourceWeight(
  tier: ContextTier,
  options?: { speakerConfidence?: SpeakerConfidence },
): number {
  switch (tier) {
    case "T1_evolution":
      return SOURCE_WEIGHTS.professionalRecord;
    case "T2_chart":
      return SOURCE_WEIGHTS.professionalRecord;
    case "T3_exams":
      return SOURCE_WEIGHTS.examReportWithConclusion;
    case "T3.5_retrieval":
      return SOURCE_WEIGHTS.retrievedHistory;
    case "T4_consultation":
      return consultationWeight(options?.speakerConfidence);
    case "T5_journal":
      return SOURCE_WEIGHTS.patientReport;
    case "T6_daily":
      return SOURCE_WEIGHTS.selfReportedMetric;
    case "T7_chat_history":
      return SOURCE_WEIGHTS.conversation;
    case "T8_evidence":
      return SOURCE_WEIGHTS.guideline;
  }
}

/**
 * Classifica o laudo de exame em "com conclusão" vs "só imagem".
 * A distinção é do lado de quem lê o `aiSummary`: conclusão escrita é o que o
 * laudo AFIRMA; achado descritivo sem conclusão exige interpretação do modelo.
 */
export function examWeightFromSummary(aiSummary: string | null | undefined): number {
  const s = (aiSummary ?? "").trim();
  if (s.length === 0) return SOURCE_WEIGHTS.examReportImagingOnly;
  // Marcadores de conclusão redigida pelo radiologista/patologista.
  if (/(?:^|\n)\s*(?:conclus[ãa]o|impress[ãa]o|interpreta[çc][ãa]o|resultado)\b/i.test(s)) {
    return SOURCE_WEIGHTS.examReportWithConclusion;
  }
  // Texto longo e corrido normalmente é achado descritivo traduzido pela IA.
  return s.length > 400 ? SOURCE_WEIGHTS.examReportWithConclusion : SOURCE_WEIGHTS.examReportImagingOnly;
}

/** Peso de uma citação de literatura, considerando o tipo de estudo. */
export function weightForCitation(citation: {
  source: "consensus" | "perplexity" | "pubmed";
  studyType?: string | null;
}): number {
  const kind = classifyEvidenceKind(citation.studyType);
  if (kind) return weightForEvidenceKind(kind);
  // Consensus sintetiza literatura, mas não é guideline: meia-força por ser
  // agregado de terceiro sem tipo de estudo declarado.
  if (citation.source === "consensus") return SOURCE_WEIGHTS.systematicReview * 0.85;
  // Perplexity/PubMed sem tipo declarado só valem como contexto fraco.
  return SOURCE_WEIGHTS.selfReportedMetric;
}

/* ------------------------------------------------------------------ */
/* Resolução de conflito                                              */
/* ------------------------------------------------------------------ */

export type ConflictVerdict = "higher_wins" | "divergence_report" | "insufficient_data";

/**
 * Regra de conflito entre duas fontes que descrevem o MESMO fato.
 *
 * A regra que muda o produto: diferença pequena de peso não "escolhe" uma fonte
 * em silêncio — o profissional precisa saber que houve divergência. Só quando a
 * diferença é grande o suficiente para não ser ambigüidade de anotação é que a
 * fonte mais forte vence diretamente.
 *
 * A tolerância de 0.15 foi escolhida para que:
 *  - consulta de baixa confiança (0.85) vs evolução (1.0) → divergência (diferença
 *    0.15 está no limite, tratada como divergência);
 *  - relato (0.5) vs evolução (1.0) → a evolução vence, mas a instrução do prompt
 *    ainda manda avisar da divergência (ver `buildReportComparisonBlock`);
 *  - laudo (0.8) vs guideline (0.95) → divergência, porque laudo contra diretriz
 *    é exatamente o caso em que ninguém deve decidir sem o profissional.
 */
export const CONFLICT_WEIGHT_TOLERANCE = 0.15;

export function resolveSourceConflict(
  a: { weight: number; kind: SourceKind },
  b: { weight: number; kind: SourceKind },
): { verdict: ConflictVerdict; winner?: SourceKind; gap: number } {
  const gap = Math.abs(a.weight - b.weight);
  if (gap < 1e-9) return { verdict: "insufficient_data", gap: 0 };
  if (gap <= CONFLICT_WEIGHT_TOLERANCE) return { verdict: "divergence_report", gap };
  return {
    verdict: "higher_wins",
    winner: a.weight > b.weight ? a.kind : b.kind,
    gap,
  };
}

/* ------------------------------------------------------------------ */
/* Ordenação de literatura                                            */
/* ------------------------------------------------------------------ */

/**
 * Reordena citações por força da evidência, do mais forte para o mais fraco.
 * É o que o `dedupeCitations` deveria ter feito desde o início — hoje a ordem é
 * a de chegada, então um case report pode aparecer como [1] e um guideline como
 * [5], e o modelo cita o primeiro número.
 *
 * Empate: mantém a ordem original (sort estável na V8/Node moderno).
 */
export function sortCitationsByEvidenceStrength<
  T extends { source: "consensus" | "perplexity" | "pubmed"; studyType?: string | null },
>(citations: T[]): T[] {
  return citations
    .map((citation, index) => ({ citation, index, weight: weightForCitation(citation) }))
    .sort((a, b) => (b.weight - a.weight) || (a.index - b.index))
    .map((entry) => entry.citation);
}

/** Só o que serve como âncora normativa (guideline/meta/sistemática). */
export function isHighValueEvidence(citation: {
  studyType?: string | null;
}): boolean {
  return classifyEvidenceKind(citation.studyType) != null;
}
