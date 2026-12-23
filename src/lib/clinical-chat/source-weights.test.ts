import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONTEXT_TIER_FLOOR,
  CONTEXT_TIER_BUDGET,
  TIER_AUTHORITY_ORDER,
  buildInformationHierarchyRules,
  tierHeader,
} from "./context-hierarchy";
import { TierBudget } from "./tier-budget";
import {
  SOURCE_WEIGHTS,
  classifyEvidenceKind,
  consultationWeight,
  examWeightFromSummary,
  resolveSourceConflict,
  sortCitationsByEvidenceStrength,
  tierSourceWeight,
  weightForCitation,
  weightForEvidenceKind,
} from "./source-weights";

// ── Lacuna 1: comportamento do TierBudget sob orçamento apertado ────────────

test("TierBudget: orçamento apertado degrada o tier de MENOR prioridade, não o último que chegou", () => {
  const budget = new TierBudget(4_000);
  const evolution = budget.take("T1_evolution", "[T1]\n", "x".repeat(3_000));
  const journal = budget.take("T5_journal", "[T5]\n", "y".repeat(6_000));
  assert.ok(evolution, "prontuário precisa caber");
  assert.ok(journal, "relato precisa caber no espaço restante");
  assert.deepEqual(budget.degradedByPriority(), ["T5_journal"]);
});

test("TierBudget: relato grande não derruba o prontuário depois dele", () => {
  // Total grande o suficiente para a reserva clínica (T1 piso 2500) caber.
  const budget = new TierBudget(20_000);
  budget.take("T5_journal", "[T5]\n", "y".repeat(6_000));
  const evolution = budget.take("T1_evolution", "[T1]\n", "x".repeat(8_000));
  assert.ok(evolution, "prontuário ainda deve entrar");
  assert.ok(evolution!.length >= CONTEXT_TIER_FLOOR.T1_evolution!, "piso do T1 respeitado");
});

test("TierBudget: ordem de degradação segue o rank (T5 antes de T1)", () => {
  const budget = new TierBudget(3_000);
  budget.take("T1_evolution", "[T1]\n", "x".repeat(2_000));
  budget.take("T5_journal", "[T5]\n", "y".repeat(2_000));
  budget.take("T7_chat_history", "[T7]\n", "z".repeat(2_000));
  const order = budget.degradedByPriority();
  const idxJournal = order.indexOf("T5_journal");
  const idxChat = order.indexOf("T7_chat_history");
  assert.ok(idxJournal < idxChat, `T5 deve vir antes de T7 em ${order.join(",")}`);
});

test("TierBudget: room respeita o piso do tier clínico mesmo sem saldo por tier", () => {
  // Total de 3.000 (< teto do T1), então o T1 não deve ser cortado a 3.000 pelo
  // saldo — mas também não pode estourar o total. O piso nunca piora o room.
  const healthy = new TierBudget(42_000);
  assert.equal(healthy.room("T1_evolution"), 16_000);

  const exhausted = new TierBudget(3_000);
  exhausted.take("T1_evolution", "[T1]\n", "x".repeat(16_000));
  // Total de origem menor que o piso → sem espaço e sem furar o orçamento.
  assert.equal(exhausted.room("T4_consultation"), 0);
});

test("TierBudget: piso garante T4 mínimo com total saudável", () => {
  const budget = new TierBudget();
  budget.take("T8_evidence", "[T8]\n", "z".repeat(4_000));
  // O T4 nunca foi tocado: o teto do tier (10.000) é o que limita, acima do piso.
  assert.equal(budget.room("T4_consultation"), CONTEXT_TIER_BUDGET.T4_consultation);
  assert.ok(budget.room("T4_consultation") >= CONTEXT_TIER_FLOOR.T4_consultation!);
});

test("TierBudget: piso olha o total ORIGINAL, não o saldo por tier", () => {
  // Um tier com teto esgotado e total ainda grande: o piso restaura o mínimo.
  const budget = new TierBudget(42_000);
  budget.take("T2_chart", "[T2]\n", "c".repeat(3_000));
  assert.equal(budget.room("T2_chart"), CONTEXT_TIER_FLOOR.T2_chart);
});

// ── Lacuna 2: withFloors de verdade ─────────────────────────────────────────

test("pisos: só tiers clínicos têm piso; relato/literatura podem sumir", () => {
  assert.ok(CONTEXT_TIER_FLOOR.T1_evolution! > 0);
  assert.equal(CONTEXT_TIER_FLOOR.T5_journal, undefined);
  assert.equal(CONTEXT_TIER_FLOOR.T8_evidence, undefined);
});

// ── Lacuna 3: simetria do lado paciente ─────────────────────────────────────

test("regras do paciente: ordem invertida e regra de divergência com data", () => {
  const rules = buildInformationHierarchyRules({ audience: "patient" });
  assert.match(rules, /profissional de sa[úu]de orientou/);
  assert.match(rules, /n[ãa]o reescreve a orienta[çc][ãa]o do profissional/);
  assert.match(rules, /DD\/MM/);
});

test("regras do paciente: sem bloco de T3.5 não menciona busca", () => {
  const withRetrieval = buildInformationHierarchyRules({
    audience: "professional",
    hasRetrieval: true,
  });
  assert.match(withRetrieval, /T3\.5/);
  const without = buildInformationHierarchyRules({ audience: "professional" });
  assert.doesNotMatch(without, /T3\.5/);
});

test("regras do profissional: ordem de autoridade é a do produto", () => {
  const rules = buildInformationHierarchyRules({ audience: "professional" });
  const consulta = rules.indexOf("Consulta gravada");
  const evidencia = rules.indexOf("Diretrizes");
  const laudo = rules.indexOf("Laudos de exames");
  const relato = rules.indexOf("Relatos do paciente");
  assert.ok(consulta < evidencia, "consulta antes de evidência");
  assert.ok(evidencia < laudo, "evidência antes de laudo");
  assert.ok(laudo < relato, "laudo antes de relato");
});

// ── source-weights: ordem que o usuário definiu ─────────────────────────────

test("pesos: consulta = prontuário > guideline > meta > sistemática > laudo > relato", () => {
  const w = SOURCE_WEIGHTS;
  assert.equal(w.consultationHighConfidence, w.professionalRecord);
  assert.ok(w.guideline < w.professionalRecord);
  assert.ok(w.guideline > w.metaAnalysis);
  assert.ok(w.metaAnalysis > w.systematicReview);
  assert.ok(w.systematicReview > w.examReportWithConclusion);
  assert.ok(w.examReportWithConclusion > w.patientReport);
});

test("ordem de autoridade canônica bate com o mapa de pesos", () => {
  const indexes = TIER_AUTHORITY_ORDER.map((tier, i) => ({ tier, i }));
  assert.deepEqual(
    indexes.map((x) => x.tier).slice(0, 2),
    ["T1_evolution", "T4_consultation"],
  );
  const weightOf = (tier: (typeof TIER_AUTHORITY_ORDER)[number]) =>
    tierSourceWeight(tier, { speakerConfidence: "high" });
  for (let i = 1; i < TIER_AUTHORITY_ORDER.length; i++) {
    const prev = weightOf(TIER_AUTHORITY_ORDER[i - 1]!);
    const cur = weightOf(TIER_AUTHORITY_ORDER[i]!);
    // T2 não entra nessa escada (é ficha, não fonte) — compara o resto.
    if (TIER_AUTHORITY_ORDER[i] === "T2_chart") continue;
    assert.ok(prev >= cur, `${TIER_AUTHORITY_ORDER[i - 1]} (${prev}) deve ser >= ${TIER_AUTHORITY_ORDER[i]} (${cur})`);
  }
});

test("consulta com diarização de baixa confiança pesa menos que evolução", () => {
  assert.equal(consultationWeight("high"), SOURCE_WEIGHTS.consultationHighConfidence);
  assert.equal(consultationWeight("low"), SOURCE_WEIGHTS.consultationLowConfidence);
  // Sem metadado (consulta antiga) → peso cheio, não punir o passado.
  assert.equal(consultationWeight(undefined), SOURCE_WEIGHTS.consultationHighConfidence);
  assert.ok(consultationWeight("low") < SOURCE_WEIGHTS.professionalRecord);
});

test("classificação de evidência: guideline/meta/sistemática e nada além", () => {
  assert.equal(classifyEvidenceKind("guideline"), "guideline");
  assert.equal(classifyEvidenceKind("Practice Guideline"), "guideline");
  assert.equal(classifyEvidenceKind("meta-analysis"), "meta_analysis");
  assert.equal(classifyEvidenceKind("systematic review and meta-analysis"), "meta_analysis");
  assert.equal(classifyEvidenceKind("Systematic Review"), "systematic_review");
  assert.equal(classifyEvidenceKind("RCT"), null);
  assert.equal(classifyEvidenceKind("case reports"), null);
  assert.equal(classifyEvidenceKind(null), null);
  assert.ok(weightForEvidenceKind("guideline") > weightForEvidenceKind("systematic_review"));
  assert.equal(weightForEvidenceKind(null), 0);
});

test("laudo: conclusão textual pesa mais que achado apenas descritivo", () => {
  const withConclusion = examWeightFromSummary("Conclusão: discreta gonartrose medial.");
  const imagingOnly = examWeightFromSummary("imagem com contraste, achado a esclarecer");
  assert.ok(withConclusion > imagingOnly);
  assert.equal(examWeightFromSummary(null), SOURCE_WEIGHTS.examReportImagingOnly);
});

test("citações: guideline vem primeiro mesmo chegando por último", () => {
  const sorted = sortCitationsByEvidenceStrength([
    { source: "pubmed" as const, studyType: "case reports", title: "case" },
    { source: "perplexity" as const, studyType: null, title: "web" },
    { source: "pubmed" as const, studyType: "guideline", title: "guideline" },
    { source: "pubmed" as const, studyType: "systematic review", title: "sr" },
  ]);
  assert.deepEqual(sorted.map((c) => c.title), ["guideline", "sr", "case", "web"]);
  assert.ok(weightForCitation({ source: "pubmed", studyType: "guideline" }) > 0.9);
});

// ── conflito ────────────────────────────────────────────────────────────────

test("conflito: pesos próximos exigem reportar divergência, não escolher em silêncio", () => {
  // 0.95 (guideline) vs 0.85 (consulta ambígua): gap 0.10 → divergência.
  const guidelineVsAmbiguousConsultation = resolveSourceConflict(
    { weight: 0.95, kind: "guideline" },
    { weight: 0.85, kind: "consultation" },
  );
  assert.equal(guidelineVsAmbiguousConsultation.verdict, "divergence_report");

  // 0.8 (laudo) vs 0.95 (diretriz): a divergência que ninguém deve resolver só.
  const examVsGuideline = resolveSourceConflict(
    { weight: 0.8, kind: "exam_report" },
    { weight: 0.95, kind: "guideline" },
  );
  assert.equal(examVsGuideline.verdict, "divergence_report");
});

test("conflito: diferença grande decide, mas gap fica registrado", () => {
  const verdict = resolveSourceConflict(
    { weight: 1.0, kind: "professional_record" },
    { weight: 0.5, kind: "patient_report" },
  );
  assert.equal(verdict.verdict, "higher_wins");
  assert.equal(verdict.winner, "professional_record");
  assert.ok(verdict.gap > 0.15);
});

test("header do tier mantém rótulo legível e detalhe", () => {
  const header = tierHeader("T4_consultation", "turnos [P:] profissional");
  assert.match(header, /T4_consultation/);
  assert.match(header, /turnos/);
});
