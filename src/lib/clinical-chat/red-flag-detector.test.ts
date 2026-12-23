import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NO_RISK,
  RED_FLAG_RULES,
  buildRedFlagPromptBlock,
  clinicalRiskAssessmentSchema,
  evaluateClinicalRisk,
} from "./red-flag-detector";
import {
  buildReportComparisonBlock,
  compareReportToEvidence,
  compareReportToTopTier,
} from "./report-comparison";
import { SOURCE_WEIGHTS } from "./source-weights";

// ── Red flag: severidade ────────────────────────────────────────────────────

test("red flag: dor torácica com irradiação é CRITICAL e trava exercício", () => {
  const risk = evaluateClinicalRisk({
    reportText: "Hoje comecei com dor no peito que vai para o braço esquerdo.",
  });
  assert.equal(risk.severity, "CRITICAL");
  assert.equal(risk.hasRedFlag, true);
  assert.equal(risk.lockPatientExerciseAdvice, true);
  assert.equal(risk.escalateToEmergency, true);
  assert.equal(risk.triggerId, "chest_pain_radiating");
});

test("red flag: negação NÃO dispara (falso positivo mais comum)", () => {
  const risk = evaluateClinicalRisk({ reportText: "Não sinto dor no peito, só um incômodo." });
  assert.equal(risk.severity, "NONE");
});

test("red flag: negação DEPOIS do sintoma não anula o sinal", () => {
  const risk = evaluateClinicalRisk({
    reportText: "Estou com dor no peito, não aguento mais de tanta dor.",
  });
  assert.equal(risk.hasRedFlag, true);
});

test("red flag: citação de terceiro não é sinal do paciente", () => {
  const risk = evaluateClinicalRisk({
    reportText: "Minha mãe teve dor no peito ontem, mas comigo está tudo bem.",
  });
  assert.equal(risk.severity, "NONE");
});

test("red flag: déficit neurológico e cauda equina são CRITICAL", () => {
  const deficit = evaluateClinicalRisk({ reportText: "De repente perdi a força no braço direito." });
  assert.equal(deficit.severity, "CRITICAL");
  // Anestesia em sela não tem marcador de tempo agudo no texto ("na região da
  // sela"), então a regra precisa ser CRITICAL SEM depender de ACUTE_RE.
  const cauda = evaluateClinicalRisk({ reportText: "Estou com anestesia em sela e não consigo urinar." });
  assert.equal(cauda.severity, "CRITICAL");
  assert.equal(cauda.triggerId, "cauda_equina");
});

test("red flag: risco de autoagressão é CRITICAL mesmo citando 'ela'", () => {
  const risk = evaluateClinicalRisk({ reportText: "Não quero mais viver." });
  assert.equal(risk.severity, "CRITICAL");
  assert.equal(risk.triggerId, "self_harm_risk");
});

test("red flag: piora aguda sem sinal clássico é HIGH (trava parcial)", () => {
  const risk = evaluateClinicalRisk({
    reportText: "A dor piorou muito depois da sessão de ontem, está insuportável.",
  });
  assert.equal(risk.severity, "HIGH");
  assert.equal(risk.lockPatientExerciseAdvice, true);
  assert.equal(risk.escalateToEmergency, false);
  assert.equal(risk.triggerPrioritySlot, true);
});

test("red flag: interrupção de tratamento é HIGH", () => {
  const risk = evaluateClinicalRisk({ reportText: "Parei o antibiótico porque passei mal." });
  assert.equal(risk.severity, "HIGH");
});

test("red flag: aderência baixa é MEDIUM (registro silencioso)", () => {
  const risk = evaluateClinicalRisk({ reportText: "Vivo esquecendo de tomar o remédio da manhã." });
  assert.equal(risk.severity, "MEDIUM");
  assert.equal(risk.lockPatientExerciseAdvice, false);
});

test("red flag: dor crônica antiga não vira emergência", () => {
  const risk = evaluateClinicalRisk({ reportText: "Tenho dor torácica há 3 anos, sempre igual." });
  assert.notEqual(risk.severity, "CRITICAL");
});

test("red flag: divergência com evolução que esperava melhora sobe para HIGH", () => {
  const risk = evaluateClinicalRisk({
    reportText: "A perna está pior, está aumentando a dor.",
    expectedContext: { text: "Evolução esperada de melhora progressiva.", expectsImprovement: true },
  });
  assert.equal(risk.severity, "HIGH");
  assert.equal(risk.triggerId, "divergence_from_expected_improvement");
});

test("red flag: texto vazio não inventa risco", () => {
  assert.deepEqual(evaluateClinicalRisk({ reportText: "   " }), NO_RISK);
});

test("red flag: toda regra tem id, label e pelo menos um padrão", () => {
  for (const rule of RED_FLAG_RULES) {
    assert.ok(rule.id.length > 0);
    assert.ok(rule.label.length > 0);
    assert.ok(rule.patterns.length > 0);
    assert.ok(["CRITICAL", "HIGH", "MEDIUM"].includes(rule.severity));
  }
  const ids = RED_FLAG_RULES.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, "ids não podem repetir");
});

test("red flag: schema Zod aceita a saída real", () => {
  const risk = evaluateClinicalRisk({ reportText: "Sinto falta de ar súbita." });
  assert.equal(clinicalRiskAssessmentSchema.safeParse(risk).success, true);
});

test("red flag: bloco de prompt muda com a severidade", () => {
  const critical = buildRedFlagPromptBlock(
    evaluateClinicalRisk({ reportText: "Dor no peito agora, apertando." }),
  );
  assert.match(critical, /TRAVA DE SEGURANÇA/);
  assert.match(critical, /SAMU/);
  assert.equal(buildRedFlagPromptBlock(NO_RISK), "");
});

// ── Comparativo relato × top tier ───────────────────────────────────────────

const expected = {
  text: "Orientei caminhada leve, 3x por semana.",
  kind: "professional_record" as const,
  weight: SOURCE_WEIGHTS.professionalRecord,
};

test("comparativo: melhora alinhada ao plano tranquiliza", () => {
  const c = compareReportToTopTier({
    reportText: "Estou melhor, consegui caminhar sem dor.",
    expected,
  });
  assert.equal(c.level, "reassure");
  assert.match(c.promptInstruction, /Tranquilize/);
});

test("comparativo: piora orienta a contatar o profissional", () => {
  const c = compareReportToTopTier({
    reportText: "A dor piorou muito desde ontem.",
    expected,
  });
  assert.equal(c.level, "advise_contact");
  assert.match(c.promptInstruction, /contatar|reavaliar/);
});

test("comparativo: interromper o plano é prioridade", () => {
  const c = compareReportToTopTier({
    reportText: "Parei com os exercícios porque doeu.",
    expected,
  });
  assert.equal(c.level, "advise_priority");
});

test("comparativo: sinal de alarme vira urgência e ignora comparação", () => {
  const c = compareReportToTopTier({
    reportText: "Piorou, e agora não consigo respirar.",
    expected,
    redFlags: ["dispneia"],
  });
  assert.equal(c.level, "urgent");
});

test("comparativo: sem top tier não tranquiliza nem alerta", () => {
  const c = compareReportToTopTier({ reportText: "Sigo do jeito que estava." });
  assert.equal(c.level, "neutral");
  assert.equal(buildReportComparisonBlock(c), "");
});

test("comparativo: negação de sintoma esperado é informação positiva", () => {
  const c = compareReportToTopTier({
    reportText: "Não sinto dor nenhuma no joelho esta semana.",
    expected,
    domains: ["pain"],
  });
  assert.equal(c.level, "reassure");
});

test("comparativo vs evidência: evidência de alto valor nunca rebaixa alerta", () => {
  const c = compareReportToEvidence({
    reportText: "Piorou muito.",
    bestEvidenceWeight: SOURCE_WEIGHTS.guideline,
    evidenceLabel: "PMID 123",
    topTierLevel: "advise_contact",
  });
  assert.ok(["advise_contact", "advise_priority", "urgent"].includes(c.level));
});

test("comparativo vs evidência: sem evidência mantém o nível do top tier", () => {
  const c = compareReportToEvidence({
    reportText: "Melhorou.",
    bestEvidenceWeight: 0,
    topTierLevel: "reassure",
  });
  assert.equal(c.level, "reassure");
  assert.equal(c.promptInstruction, "");
});

test("comparativo: bloco do prompt existe quando não é neutro", () => {
  const c = compareReportToTopTier({ reportText: "Piorou a dor.", expected });
  const block = buildReportComparisonBlock(c);
  assert.match(block, /COMPARATIVO DO RELATO/);
});
