import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkSharingConsent,
  isMinor,
  requiresGuardianConsent,
  requiresStrictGuardianConsent,
} from "./minor-consent";
import {
  formatLifeStageCheckLine,
  lifeStageCheckTemplate,
  validateLifeStageCheckData,
} from "./life-stage-check";

const NOW = new Date("2026-11-15T12:00:00.000Z");
const CHILD_DOB = new Date("2023-05-01T00:00:00.000Z");
const ADULT_DOB = new Date("1990-01-01T00:00:00.000Z");

test("criança de 3 anos é menor e exige consentimento estrito", () => {
  assert.equal(isMinor(CHILD_DOB, NOW), true);
  assert.equal(requiresGuardianConsent(CHILD_DOB, NOW), true);
  assert.equal(requiresStrictGuardianConsent(CHILD_DOB, NOW), true);
});

test("adulto não exige consentimento", () => {
  assert.equal(requiresGuardianConsent(ADULT_DOB, NOW), false);
  assert.deepEqual(
    checkSharingConsent({
      dateOfBirth: ADULT_DOB,
      relationship: "self",
      isOwnerOrGuardian: true,
      consentGiven: false,
      now: NOW,
    }),
    { ok: true, requiresConsent: false },
  );
});

test("menor sem checkbox marcado é bloqueado", () => {
  const result = checkSharingConsent({
    dateOfBirth: CHILD_DOB,
    relationship: "child",
    isOwnerOrGuardian: true,
    consentGiven: false,
    now: NOW,
  });
  assert.equal(result.ok, false);
});

test("não-responsável nunca compartilha dados de menor", () => {
  const result = checkSharingConsent({
    dateOfBirth: CHILD_DOB,
    relationship: "child",
    isOwnerOrGuardian: false,
    consentGiven: true,
    now: NOW,
  });
  assert.equal(result.ok, false);
});

test("responsável com consentimento prossegue", () => {
  const result = checkSharingConsent({
    dateOfBirth: CHILD_DOB,
    relationship: "child",
    isOwnerOrGuardian: true,
    consentGiven: true,
    now: NOW,
  });
  assert.deepEqual(result, { ok: true, requiresConsent: true });
});

test("gestante tem template com movimentos fetais", () => {
  const template = lifeStageCheckTemplate("pregnancy");
  assert.ok(template?.fields.some((field) => field.key === "fetalMovement"));
});

test("bebê tem template com mamadas e fraldas", () => {
  const keys = lifeStageCheckTemplate("infant")?.fields.map((field) => field.key) ?? [];
  assert.ok(keys.includes("feedings"));
  assert.ok(keys.includes("wetDiapers"));
});

test("adulto não tem template extra", () => {
  assert.equal(lifeStageCheckTemplate("adult"), null);
});

test("validação descarta campos de outro estágio", () => {
  const clean = validateLifeStageCheckData("infant", {
    feedings: 8,
    wetDiapers: 6,
    fetalMovement: 2,
    unknown: "x",
  });
  assert.deepEqual(clean, { feedings: 8, wetDiapers: 6 });
});

test("linha do prompt descreve gestação", () => {
  const line = formatLifeStageCheckLine("pregnancy", {
    fetalMovement: 2,
    systolic: 120,
    diastolic: 80,
    swelling: 1,
  });
  assert.match(line, /movimentos do bebê: normal/);
  assert.match(line, /pressão 120\/80/);
});

test("linha do prompt descreve bebê", () => {
  const line = formatLifeStageCheckLine("infant", {
    feedings: 7,
    wetDiapers: 5,
    temperatureC: 37.2,
  });
  assert.match(line, /7 mamadas\/refeições/);
  assert.match(line, /37\.2°C/);
});
