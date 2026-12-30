import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAlertBody, alertPushUrl } from "./journal-alert";
import type { JournalTriage } from "./assess-journal-entry";

const triage: JournalTriage = {
  version: 1,
  severity: "CRITICAL",
  hasRedFlag: true,
  triggerId: "chest_pain_radiating",
  level: "urgent",
  blockExerciseAdvice: true,
  escalateToEmergency: true,
  offerPrioritySlot: false,
  baselineDate: "2026-11-10",
  summary: "Dor torácica com irradiação: «sinto dor no peito»",
  assessedAt: "2026-11-24T12:00:00.000Z",
};

test("alerta: corpo traz severidade, sinal e data de comparação", () => {
  const body = buildAlertBody({
    triage,
    patientName: "Maria",
    reportDate: new Date("2026-11-24T12:00:00.000Z"),
  });
  assert.match(body, /CRITICAL/);
  assert.match(body, /Dor torácica/);
  assert.match(body, /2026-11-10/);
  assert.match(body, /urg[êe]ncia/);
});

test("alerta: não vaza transcrição literal — só o essencial clínico", () => {
  const body = buildAlertBody({
    triage,
    patientName: "Maria",
    reportDate: new Date("2026-11-24T12:00:00.000Z"),
  });
  // O campo `summary` contém um trecho curto, mas o corpo NÃO deve conter
  // instrução para o paciente ler a transcrição inteira.
  assert.doesNotMatch(body, /transcri/i);
  assert.ok(body.length <= 2_000, "corpo do alerta precisa ser curto");
});

test("alerta: menciona retorno antecipado só quando sugerido", () => {
  const without = buildAlertBody({
    triage,
    patientName: "Maria",
    reportDate: new Date(),
  });
  assert.doesNotMatch(without, /retorno antecipado/);

  const withSlot = buildAlertBody({
    triage: { ...triage, offerPrioritySlot: true, escalateToEmergency: false, severity: "HIGH" },
    patientName: "Maria",
    reportDate: new Date(),
  });
  assert.match(withSlot, /retorno antecipado/);
  assert.doesNotMatch(withSlot, /urg[êe]ncia/);
});

test("alerta: nome do paciente é sanitizado e truncado", () => {
  const body = buildAlertBody({
    triage,
    patientName: "A".repeat(500),
    reportDate: new Date(),
  });
  const nameLine = body.split("\n")[0]!;
  assert.ok(nameLine.length <= 140, `linha do nome longa: ${nameLine.length}`);
});

test("push: deep-link abre a ficha no relato exato do alerta", () => {
  const url = alertPushUrl("chart_123", "entry_abc");
  assert.equal(url, "/dashboard/patients/chart_123?tab=mapa&journal=entry_abc");
});

test("push: id de relato com caractere especial não quebra o deep-link", () => {
  const url = alertPushUrl("chart_123", "a&b=c");
  assert.match(url, /journal=a%26b%3Dc$/);
  // O parâmetro de aba precisa continuar íntegro.
  assert.match(url, /\?tab=mapa&/);
});
