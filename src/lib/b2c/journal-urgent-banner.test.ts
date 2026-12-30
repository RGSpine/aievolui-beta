import { test } from "node:test";
import assert from "node:assert/strict";
import { buildJournalUrgentBanner } from "./journal-urgent-banner";

const base = {
  escalateToEmergency: false,
  offerPrioritySlot: false,
  blockExerciseAdvice: false,
} as const;

test("sem triagem: nada interrompe o paciente", () => {
  assert.equal(buildJournalUrgentBanner(null), null);
  assert.equal(buildJournalUrgentBanner(undefined), null);
});

test("CRITICAL: encaminha para urgência com SAMU e tom emergency", () => {
  const banner = buildJournalUrgentBanner({ ...base, severity: "CRITICAL" });
  assert.ok(banner);
  assert.equal(banner.tone, "emergency");
  assert.match(banner.body, /192/);
  assert.match(banner.body, /pronto atendimento/);
  // Nunca dá diagnóstico nem prescreve remédio.
  assert.doesNotMatch(banner.body, /diagn[óo]stico/i);
  assert.doesNotMatch(banner.body, /tome |rem[ée]dio/i);
});

test("escalateToEmergency manda procurar urgência mesmo em HIGH", () => {
  const banner = buildJournalUrgentBanner({
    ...base,
    severity: "HIGH",
    escalateToEmergency: true,
  });
  assert.ok(banner);
  assert.equal(banner.tone, "emergency");
  assert.match(banner.body, /192/);
});

test("HIGH sem escalonamento: atenção, não emergência", () => {
  const banner = buildJournalUrgentBanner({ ...base, severity: "HIGH" });
  assert.ok(banner);
  assert.equal(banner.tone, "attention");
  assert.doesNotMatch(banner.body, /192|pronto atendimento/);
});

test("oferta de retorno antecipado troca a ação para a agenda", () => {
  const banner = buildJournalUrgentBanner({
    ...base,
    severity: "HIGH",
    offerPrioritySlot: true,
  });
  assert.ok(banner);
  assert.equal(banner.actionHref, "/mapa-saude/agenda");
  assert.match(banner.actionLabel, /Antecipar/);
});

test("sem oferta de retorno, a ação leva à conversa com a Esther", () => {
  const banner = buildJournalUrgentBanner({ ...base, severity: "HIGH" });
  assert.ok(banner);
  assert.equal(banner.actionHref, "/mapa-saude/perguntas");
});

test("bloqueio de exercício aparece no texto, nunca como liberação", () => {
  const blocked = buildJournalUrgentBanner({
    ...base,
    severity: "HIGH",
    blockExerciseAdvice: true,
  });
  assert.ok(blocked);
  assert.match(blocked.body, /evite|n[ãa]o fa[çc]a esfor[çc]o/i);
});
