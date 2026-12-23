/**
 * AVALIAÇÃO DE UM RELATO ÀS CEGAS — a ponte entre o diário e a trava clínica.
 *
 * Toda vez que o paciente grava/escreve um relato, este módulo:
 *   1. carrega o texto literal (sem o marcador técnico de medidas);
 *   2. carrega a baseline do profissional (`clinical-baseline.ts`);
 *   3. roda `assessPatientReport` (red flag + comparativo);
 *   4. devolve o que a UI e o alerta B2B precisam.
 *
 * IMPORTANTE: este módulo **não pausa** a gravação do relato. Um erro aqui nunca
 * pode impedir o paciente de registrar o que sente — por isso quem chama deve
 * tratar a falha como "sem avaliação", nunca como "relato inválido".
 */
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { journalBodyForDisplay } from "@/lib/b2c/journal-structured";
import { assessPatientReport, type ReportAssessment } from "@/lib/clinical-chat/assess-patient-report";
import { loadClinicalBaseline, type ClinicalBaseline } from "@/lib/clinical-chat/clinical-baseline";
import { clinicalRiskAssessmentSchema } from "@/lib/clinical-chat/red-flag-detector";

/**
 * O que vai para o banco em `HealthJournalEntry.triage`.
 *
 * Versão explícita para que uma mudança na forma não quebre leitura antiga:
 * quem lê trata `version !== 1` como "linha antiga, sem triagem".
 */
export const journalTriageSchema = z.object({
  version: z.literal(1),
  severity: clinicalRiskAssessmentSchema.shape.severity,
  hasRedFlag: z.boolean(),
  triggerId: z.string().max(80).nullable(),
  level: z.enum(["neutral", "reassure", "advise_contact", "advise_priority", "urgent"]),
  blockExerciseAdvice: z.boolean(),
  escalateToEmergency: z.boolean(),
  offerPrioritySlot: z.boolean(),
  /** Data (yyyy-mm-dd) da fonte top tier usada na comparação. */
  baselineDate: z.string().max(10).nullable(),
  /** Frase curta para o profissional. Nunca vai para o paciente crua. */
  summary: z.string().max(600).default(""),
  assessedAt: z.string().datetime(),
});

export type JournalTriage = z.infer<typeof journalTriageSchema>;

export type JournalReportAssessment = {
  assessment: ReportAssessment;
  baseline: ClinicalBaseline | null;
  /** Texto do relato já limpo (sem marcador). */
  reportText: string;
  /** Domínios declarados no relato. */
  domains: string[];
};

function domainKeys(entry: { body: string; domains?: unknown }): string[] {
  const resolved = journalBodyForDisplay(entry).domains;
  if (!resolved?.domains) return [];
  return Object.entries(resolved.domains)
    .filter(([, value]) => value != null)
    .map(([key]) => key);
}

/**
 * Avalia um relato já persistido. Recebe o `id` para reler do banco — o texto
 * que a rota tem em mãos é o `composed.body` com marcador; ler de volta garante
 * que a avaliação usa exatamente o que ficou salvo (e que o marcador não vira
 * sintoma).
 */
export async function assessJournalEntry(params: {
  entryId: string;
  healthProfileId: string;
  bestEvidenceWeight?: number;
  evidenceLabel?: string | null;
}): Promise<JournalReportAssessment | null> {
  const entry = await prisma.healthJournalEntry.findUnique({
    where: { id: params.entryId },
    select: { id: true, body: true, domains: true, createdAt: true, healthProfileId: true },
  });
  if (!entry || entry.healthProfileId !== params.healthProfileId) return null;

  const display = journalBodyForDisplay(entry);
  const reportText = [display.text, display.declared].filter(Boolean).join(" ").trim();
  if (!reportText) return null;

  const baseline = await loadClinicalBaseline({
    healthProfileId: params.healthProfileId,
    now: entry.createdAt,
  }).catch(() => null);

  const assessment = assessPatientReport({
    reportText,
    reportedAt: entry.createdAt,
    domains: domainKeys(entry),
    expected: baseline
      ? {
          text: baseline.text,
          kind: baseline.kind,
          weight: baseline.weight,
          expectsImprovement: baseline.expectsImprovement,
        }
      : null,
    bestEvidenceWeight: params.bestEvidenceWeight,
    evidenceLabel: params.evidenceLabel,
  });

  return { assessment, baseline, reportText, domains: domainKeys(entry) };
}

/** Converte a avaliação no registro persistível (versão 1). */
export function toJournalTriage(
  result: JournalReportAssessment,
  now = new Date(),
): JournalTriage {
  const { assessment, baseline } = result;
  return {
    version: 1,
    severity: assessment.risk.severity,
    hasRedFlag: assessment.risk.hasRedFlag,
    triggerId: assessment.risk.triggerId,
    level: assessment.level,
    blockExerciseAdvice: assessment.blockExerciseAdvice,
    escalateToEmergency: assessment.escalateToEmergency,
    offerPrioritySlot: assessment.offerPrioritySlot,
    baselineDate: baseline?.date ?? null,
    summary: assessment.risk.divergenceSummary.slice(0, 600),
    assessedAt: now.toISOString(),
  };
}

/** Leitura tolerante: linha antiga ou JSON inválido → `null`, nunca exceção. */
export function parseJournalTriage(raw: unknown): JournalTriage | null {
  const parsed = journalTriageSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * O paciente precisa ver alguma coisa AGORA?
 *
 * Regra de produto: só CRITICAL e HIGH interrompem o fluxo do paciente. MEDIUM é
 * registro silencioso (educação em saúde na conversa), e `reassure` é a Ester
 * conversando depois — não um banner na cara dele.
 */
export function shouldNotifyPatient(triage: JournalTriage): boolean {
  return triage.severity === "CRITICAL" || triage.severity === "HIGH";
}

/** O profissional precisa ser avisado? Só HIGH/CRITICAL, e nunca duplicado. */
export function shouldAlertProfessional(triage: JournalTriage): boolean {
  return triage.severity === "CRITICAL" || triage.severity === "HIGH";
}
