import test from "node:test";
import assert from "node:assert/strict";
import { parsePatientNameFromGoogleSummary } from "./google-calendar-import";

test("parsePatientNameFromGoogleSummary extrai nome após Consulta —", () => {
  assert.equal(parsePatientNameFromGoogleSummary("Consulta — Maria Silva"), "Maria Silva");
  assert.equal(parsePatientNameFromGoogleSummary("consulta - João"), "João");
});

test("parsePatientNameFromGoogleSummary usa summary genérico", () => {
  assert.equal(parsePatientNameFromGoogleSummary("Reunião equipe"), "Reunião equipe");
});

test("parsePatientNameFromGoogleSummary retorna null para vazio", () => {
  assert.equal(parsePatientNameFromGoogleSummary(""), null);
  assert.equal(parsePatientNameFromGoogleSummary("  "), null);
});
