/**
 * AVALIAÇÃO DE RELATO — ponto único que os chamadores usam.
 *
 * Liga os dois motores determinísticos numa saída só:
 *  - `red-flag-detector`    → severidade e travas (CRITICAL/HIGH/MEDIUM)
 *  - `report-comparison`    → "tranquilizar ou orientar a consultar" vs top tier
 *
 * POR QUE UM MÓDULO DE LIGAÇÃO
 * Chamar os dois separadamente em cada rota garante que alguém, algum dia, chame
 * só um — e o produto passe a tranquilizar um paciente com sinal de alarme. Aqui
 * a regra de precedência fica num lugar só: a trava SEMPRE ganha do comparativo.
 *
 * NÃO FAZ I/O. Quem passa `expected` e `bestEvidenceWeight` é o chamador, que
 * tem acesso ao prontuário e às citações.
 */
import {
  type ClinicalRiskAssessment,
  buildRedFlagPromptBlock,
  evaluateClinicalRisk,
} from "@/lib/clinical-chat/red-flag-detector";
import {
  type ReportComparison,
  type ReportComparisonLevel,
  buildReportComparisonBlock,
  compareReportToEvidence,
  compareReportToTopTier,
  maxComparisonLevel,
} from "@/lib/clinical-chat/report-comparison";

export type ReportAssessment = {
  risk: ClinicalRiskAssessment;
  comparison: ReportComparison;
  /** Nível final: a trava prevalece sobre o comparativo. */
  level: ReportComparisonLevel;
  /** Bloco pronto para o prompt (vazio quando nada a declarar). */
  promptBlock: string;
  /** Travar sugestão de exercício/carga/manejo domiciliar na resposta. */
  blockExerciseAdvice: boolean;
  /** Endereçar para atendimento de urgência. */
  escalateToEmergency: boolean;
  /** Oferecer retorno prioritário ao profissional. */
  offerPrioritySlot: boolean;
};

const RISK_TO_LEVEL: Record<ClinicalRiskAssessment["severity"], ReportComparisonLevel> = {
  NONE: "neutral",
  MEDIUM: "neutral",
  HIGH: "advise_priority",
  CRITICAL: "urgent",
};

export function assessPatientReport(input: {
  reportText: string;
  expected?: (Parameters<typeof compareReportToTopTier>[0]["expected"] & {
    /**
     * Vem da baseline (`clinical-baseline.ts`), que lê o texto real do
     * profissional. Quando ausente, cai no heurístico de regex — mas o dado real
     * é a fonte preferida: plano de dor crônica não "espera melhora".
     */
    expectsImprovement?: boolean;
  }) | null;
  domains?: string[];
  reportedAt?: Date | null;
  bestEvidenceWeight?: number;
  evidenceLabel?: string | null;
}): ReportAssessment {
  const risk = evaluateClinicalRisk({
    reportText: input.reportText,
    expectedContext: input.expected
      ? {
          text: input.expected.text,
          expectsImprovement:
            input.expected.expectsImprovement ??
            /melhor|evolu|progress|cura|alta/i.test(input.expected.text),
        }
      : null,
  });

  const topTier = compareReportToTopTier({
    reportText: input.reportText,
    expected: input.expected,
    domains: input.domains,
    reportedAt: input.reportedAt,
    // Só sinal de alarme REAL entra como "urgente"; a frase descritiva da
    // divergência (ex.: "Piora aguda inesperada") é HIGH, não CRITICAL, e não
    // pode ser promovida a urgência ao passar por aqui.
    redFlags: risk.escalateToEmergency ? [risk.divergenceSummary] : [],
  });

  const evidenceWeight = input.bestEvidenceWeight ?? 0;
  const withEvidence = compareReportToEvidence({
    reportText: input.reportText,
    bestEvidenceWeight: evidenceWeight,
    evidenceLabel: input.evidenceLabel ?? null,
    topTierLevel: topTier.level,
  });

  // Precedência: severidade clínica > comparativo vs evidência > comparativo vs top tier.
  const level = maxComparisonLevel(RISK_TO_LEVEL[risk.severity], withEvidence.level);

  // Evidência de alto valor sem contradição: instrui o modelo a citar a
  // referência ao manter o paciente. Sem instrução própria, o modelo não sabe
  // que PODE citar e a referência vira decoração.
  const evidenceInstruction =
    evidenceWeight > 0
      ? `Ao embasar a resposta, cite a referência numerada da diretriz/revisão${
          input.evidenceLabel ? ` (${input.evidenceLabel})` : ""
        } — evidência de alto valor é âncora, não substitui o profissional.`
      : null;

  const blocks = [
    buildRedFlagPromptBlock(risk),
    buildReportComparisonBlock(
      // O bloco do comparativo não pode contradizer a trava: quando o risco é
      // CRITICAL, o comparativo não instrui nada (a trava já instruiu).
      risk.severity === "CRITICAL" ? { ...withEvidence, level: "neutral" } : { ...withEvidence, level },
    ),
    evidenceInstruction ? `EVIDÊNCIA: ${evidenceInstruction}` : "",
  ].filter(Boolean);

  return {
    risk,
    comparison: withEvidence,
    level,
    promptBlock: blocks.join("\n\n"),
    blockExerciseAdvice: risk.lockPatientExerciseAdvice || level === "urgent",
    escalateToEmergency: risk.escalateToEmergency,
    offerPrioritySlot: risk.triggerPrioritySlot || level === "advise_priority",
  };
}
