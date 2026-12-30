import { test } from "node:test";
import assert from "node:assert/strict";
import { assessPatientReport } from "./assess-patient-report";
import { SOURCE_WEIGHTS } from "./source-weights";

test("assess: evidência de alto valor é citada no bloco sem travar", () => {
  const a = assessPatientReport({
    reportText: "Sigo igual, sem piora, fazendo a caminhada.",
    expected: {
      text: "Orientei caminhada leve 3x/semana, com evolução esperada de melhora.",
      kind: "professional_record",
      weight: SOURCE_WEIGHTS.professionalRecord,
    },
    bestEvidenceWeight: SOURCE_WEIGHTS.guideline,
    evidenceLabel: "PMID 111",
  });
  // Nível neutro com evidência: o bloco da evidência ainda precisa existir, já
  // que é ele que autoriza o modelo a citar a referência ao manter o paciente.
  assert.notEqual(a.level, "urgent");
  assert.match(a.promptBlock, /EVIDÊNCIA|diretriz/i);
});

const expectedRecord = {
  text: "Orientei caminhada leve 3x/semana, com evolução esperada de melhora.",
  kind: "professional_record" as const,
  weight: SOURCE_WEIGHTS.professionalRecord,
};

test("assess: relato tranquilo com evolução esperada não trava nada", () => {
  const a = assessPatientReport({
    reportText: "Estou melhor, caminhei sem dor.",
    expected: expectedRecord,
  });
  assert.equal(a.level, "reassure");
  assert.equal(a.blockExerciseAdvice, false);
  assert.equal(a.escalateToEmergency, false);
  assert.match(a.promptBlock, /TRANQUILIZAR/);
});

test("assess: sinal de alarme prevalece sobre qualquer comparativo", () => {
  const a = assessPatientReport({
    reportText: "Estou melhor, mas de repente falta de ar.",
    expected: expectedRecord,
  });
  assert.equal(a.level, "urgent");
  assert.equal(a.escalateToEmergency, true);
  assert.equal(a.blockExerciseAdvice, true);
  // O bloco do comparativo NÃO pode instruir tranquilizar junto da trava.
  assert.doesNotMatch(a.promptBlock, /TRANQUILIZAR/);
  assert.match(a.promptBlock, /TRAVA DE SEGURANÇA/);
});

test("assess: PRIORITIZE relato de piora mesmo quando a evolução esperava melhora", () => {
  const a = assessPatientReport({
    reportText: "A dor piorou muito esta semana.",
    expected: expectedRecord,
  });
  assert.ok(["advise_priority", "urgent"].includes(a.level));
  assert.equal(a.blockExerciseAdvice, true);
  assert.equal(a.offerPrioritySlot, true);
});

test("assess: sem top tier e sem evidência, não inventa tranquilização", () => {
  const a = assessPatientReport({ reportText: "Sigo igual." });
  assert.equal(a.level, "neutral");
  assert.equal(a.promptBlock, "");
});

test("assess: evidência de alto valor é citada no bloco sem travar", () => {
  const a = assessPatientReport({
    reportText: "Sigo igual, sem piora, fazendo a caminhada.",
    expected: expectedRecord,
    bestEvidenceWeight: SOURCE_WEIGHTS.guideline,
    evidenceLabel: "PMID 111",
  });
  // Nível neutro com evidência: o bloco da evidência ainda precisa existir, já
  // que é ele que autoriza o modelo a citar a referência ao manter o paciente.
  assert.notEqual(a.level, "urgent");
  assert.match(a.promptBlock, /EVIDÊNCIA|diretriz/i);
});

test("assess: medicação esquecida de forma recorrente não é emergência", () => {
  const a = assessPatientReport({ reportText: "Vivo esquecendo de tomar o remédio da manhã." });
  // "esqueço de tomar" casa a regra de interrupção (HIGH): o importante é que
  // NUNCA vire urgência — é conversa de adesão, não sala de emergência.
  assert.notEqual(a.level, "urgent");
  assert.equal(a.escalateToEmergency, false);
});
