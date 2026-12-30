import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALERT_SEVERITIES,
  alertBody,
  alertPriority,
  alertTitle,
  compareByClinicalRisk,
  isAlertSeverity,
} from "./professional-alert-queue";

test("isAlertSeverity: só CRITICAL e HIGH viram alerta", () => {
  assert.equal(isAlertSeverity("CRITICAL"), true);
  assert.equal(isAlertSeverity("HIGH"), true);
  assert.equal(isAlertSeverity("MEDIUM"), false);
  assert.equal(isAlertSeverity("NONE"), false);
  assert.equal(isAlertSeverity(null), false);
  assert.equal(isAlertSeverity(undefined), false);
  assert.deepEqual([...ALERT_SEVERITIES], ["CRITICAL", "HIGH"]);
});

test("ordenação: CRITICAL antes de HIGH antes de comum, mesmo mais antigo", () => {
  const rows = [
    { id: "comum-novo", severity: undefined, sortAt: "2026-11-24T20:00:00.000Z" },
    { id: "high-velho", severity: "HIGH" as const, sortAt: "2026-11-20T10:00:00.000Z" },
    { id: "critical-velho", severity: "CRITICAL" as const, sortAt: "2026-11-18T10:00:00.000Z" },
    { id: "comum-velho", severity: undefined, sortAt: "2026-11-10T10:00:00.000Z" },
  ];
  const sorted = [...rows].sort(compareByClinicalRisk).map((r) => r.id);
  // O ponto: um CRITICAL de 6 dias atrás fica ACIMA de um comum de hoje.
  assert.deepEqual(sorted, ["critical-velho", "high-velho", "comum-novo", "comum-velho"]);
});

test("ordenação: dentro da mesma severidade, mais recente primeiro", () => {
  const rows = [
    { id: "h-antigo", severity: "HIGH" as const, sortAt: "2026-11-01T10:00:00.000Z" },
    { id: "h-novo", severity: "HIGH" as const, sortAt: "2026-11-24T10:00:00.000Z" },
  ];
  assert.deepEqual([...rows].sort(compareByClinicalRisk).map((r) => r.id), ["h-novo", "h-antigo"]);
});

test("título: diz o que fazer, não o que aconteceu", () => {
  assert.equal(
    alertTitle({ severity: "CRITICAL", patientName: "Maria", contextHint: " (mãe, 72 anos)" }),
    "Urgente — Maria (mãe, 72 anos)",
  );
  assert.equal(
    alertTitle({ severity: "HIGH", patientName: "João" }),
    "Revisar hoje — João",
  );
});

test("corpo: usa o sinal detectado, não repete o cabeçalho do alerta", () => {
  const body = alertBody({
    severity: "CRITICAL",
    summary: "Dor torácica com irradiação: «sinto dor no peito»",
    body: "Paciente: Maria\nData do relato: 24/11\nSeveridade: CRITICAL",
  });
  assert.match(body, /Dor torácica/);
  assert.doesNotMatch(body, /^Paciente:/);
});

test("corpo: sem resumo cai na primeira linha útil, nunca no cabeçalho", () => {
  const body = alertBody({
    severity: "HIGH",
    summary: null,
    body: "Paciente: Maria\nData do relato: 24/11\nSeveridade: HIGH\nSinal detectado: piora",
  });
  assert.doesNotMatch(body, /^Paciente:/);
  assert.doesNotMatch(body, /^Data do relato:/);
  assert.match(body, /piora/);
});

test("corpo: é curto (a caixa tem duas linhas)", () => {
  const body = alertBody({
    severity: "HIGH",
    summary: "x".repeat(500),
    body: "",
  });
  assert.ok(body.length <= 160, `corpo longo: ${body.length}`);
});

test("corpo: fallback não fica vazio mesmo sem nenhum texto", () => {
  assert.ok(alertBody({ severity: "CRITICAL", summary: null, body: "" }).length > 0);
  assert.ok(alertBody({ severity: "HIGH", summary: "  ", body: "\n\n" }).length > 0);
});

test("prioridade: alerta sempre entra como high para não perder para rotina", () => {
  assert.equal(alertPriority("CRITICAL"), "high");
  assert.equal(alertPriority("HIGH"), "high");
});
