/**
 * Retenção e revisão da trilha de auditoria de exames (LGPD art. 37/46).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS,
  MIN_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS,
  resolveRetentionDays,
  retentionCutoff,
} from "../../src/lib/patient-exam-access-retention";

describe("retenção do PatientExamAccessLog", () => {
  it("default é 5 anos (1825 dias)", () => {
    assert.equal(DEFAULT_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS, 1825);
    assert.equal(resolveRetentionDays(undefined), 1825);
  });

  it("respeita o piso mínimo de 365 dias", () => {
    assert.equal(MIN_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS, 365);
    assert.equal(resolveRetentionDays("30"), 365);
    assert.equal(resolveRetentionDays("-5"), 1825);
    assert.equal(resolveRetentionDays("not-a-number"), 1825);
  });

  it("aceita valor válido acima do piso", () => {
    assert.equal(resolveRetentionDays("2555"), 2555);
  });

  it("cutoff é now - dias", () => {
    const now = new Date("2026-12-22T12:00:00.000Z");
    const cutoff = retentionCutoff(now, 365);
    assert.equal(cutoff.toISOString(), "2025-12-22T12:00:00.000Z");
  });
});
