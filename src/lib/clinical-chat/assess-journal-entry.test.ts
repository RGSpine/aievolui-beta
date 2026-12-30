import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseJournalTriage,
  shouldAlertProfessional,
  shouldNotifyPatient,
  toJournalTriage,
  type JournalReportAssessment,
} from "./assess-journal-entry";
import type { ClinicalBaseline } from "./clinical-baseline";

// `assessJournalEntry` e `loadClinicalBaseline` dependem de Prisma; aqui só o
// que é puro é testado — a conversão, a leitura tolerante e as regras de produto.

const baseline: ClinicalBaseline = {
  text: "Orientei caminhada leve, evolução esperada de melhora.",
  kind: "professional_record",
  weight: 1.0,
  date: "2026-11-10",
  expectsImprovement: true,
  sources: 1,
};

function result(
  overrides: Partial<JournalReportAssessment["assessment"]> = {},
): JournalReportAssessment {
  const base: JournalReportAssessment["assessment"] = {
    risk: {
      hasRedFlag: false,
      severity: "NONE",
      divergenceSummary: "",
      triggerId: null,
      lockPatientExerciseAdvice: false,
      escalateToEmergency: false,
      triggerPrioritySlot: false,
    },
    comparison: { level: "neutral", promptInstruction: "", reasons: [], weightGap: 0 },
    level: "neutral",
    promptBlock: "",
    blockExerciseAdvice: false,
    escalateToEmergency: false,
    offerPrioritySlot: false,
  };
  return {
    assessment: { ...base, ...overrides },
    baseline,
    reportText: "relato",
    domains: [],
  };
}

test("triage: campo baselineDate vem da baseline usada (auditoria)", () => {
  const triage = toJournalTriage(result());
  assert.equal(triage.baselineDate, "2026-11-10");
  assert.equal(triage.version, 1);
  assert.ok(triage.assessedAt.length > 0);
});

test("triage: sem baseline o registro fica com data nula, não inventada", () => {
  const triage = toJournalTriage({ ...result(), baseline: null });
  assert.equal(triage.baselineDate, null);
  // Sem baseline o comparativo não pode afirmar nada sobre o esperado.
  assert.equal(triage.level, "neutral");
});

test("parseJournalTriage: versão desconhecida é recusada (leitura futura segura)", () => {
  const triage = toJournalTriage(result());
  // A v1 é aceita; uma v2 desconhecida precisa virar null — quem lê trata como
  // "sem triagem" em vez de interpretar campos que podem ter mudado de sentido.
  assert.notEqual(parseJournalTriage(triage), null);
  assert.equal(parseJournalTriage({ ...triage, version: 2 }), null);
});

test("parseJournalTriage: JSON inválido vira null, nunca exceção", () => {
  assert.equal(parseJournalTriage(null), null);
  assert.equal(parseJournalTriage({}), null);
  assert.equal(parseJournalTriage("lixo"), null);
  assert.equal(parseJournalTriage({ version: 99 }), null);
});

test("parseJournalTriage: ida e volta preserva os campos críticos", () => {
  const triage = toJournalTriage(
    result({
      risk: {
        hasRedFlag: true,
        severity: "HIGH",
        divergenceSummary: "Piora aguda inesperada",
        triggerId: "unexpected_acute_worsening",
        lockPatientExerciseAdvice: true,
        escalateToEmergency: false,
        triggerPrioritySlot: true,
      },
      level: "advise_priority",
      blockExerciseAdvice: true,
      offerPrioritySlot: true,
    }),
  );
  const parsed = parseJournalTriage(JSON.parse(JSON.stringify(triage)));
  assert.equal(parsed?.severity, "HIGH");
  assert.equal(parsed?.level, "advise_priority");
  assert.equal(parsed?.blockExerciseAdvice, true);
});

test("produto: só CRITICAL e HIGH interrompem o paciente", () => {
  for (const severity of ["NONE", "MEDIUM"] as const) {
    const triage = toJournalTriage(
      result({
        risk: {
          hasRedFlag: false,
          severity,
          divergenceSummary: "",
          triggerId: null,
          lockPatientExerciseAdvice: false,
          escalateToEmergency: false,
          triggerPrioritySlot: false,
        },
      }),
    );
    assert.equal(shouldNotifyPatient(triage), false, `${severity} não deve interromper`);
  }
  const critical = toJournalTriage(
    result({
      risk: {
        hasRedFlag: true,
        severity: "CRITICAL",
        divergenceSummary: "Dor torácica",
        triggerId: "chest_pain_radiating",
        lockPatientExerciseAdvice: true,
        escalateToEmergency: true,
        triggerPrioritySlot: false,
      },
    }),
  );
  assert.equal(shouldNotifyPatient(critical), true);
  assert.equal(shouldAlertProfessional(critical), true);
});

test("produto: MEDIUM não alerta profissional, mas fica registrado", () => {
  const triage = toJournalTriage(
    result({
      risk: {
        hasRedFlag: true,
        severity: "MEDIUM",
        divergenceSummary: "Aderência baixa",
        triggerId: "adherence_drop",
        lockPatientExerciseAdvice: false,
        escalateToEmergency: false,
        triggerPrioritySlot: false,
      },
    }),
  );
  assert.equal(shouldAlertProfessional(triage), false);
  assert.equal(shouldNotifyPatient(triage), false);
  assert.equal(triage.summary, "Aderência baixa", "mas fica na trilha");
});
