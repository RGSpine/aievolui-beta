import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildInformationHierarchyRules,
  CONTEXT_TIER_BUDGET,
  CONTEXT_TIER_RANK,
  tierHeader,
} from "./context-hierarchy";
import {
  computeDailyHealthMetrics,
  DEFAULT_WATER_TARGET_ML,
  formatDailyHealthTierBlock,
} from "../b2c/daily-health-metrics";
import type { DailyHealthCheckView } from "../b2c/daily-health-display";

function day(overrides: Partial<DailyHealthCheckView>): DailyHealthCheckView {
  return {
    day: "2026-11-10",
    waterMl: null,
    sleepMinutes: null,
    sleepQuality: null,
    urineColor: null,
    bristolType: null,
    stoolColor: null,
    activityMinutes: null,
    wearableSource: null,
    wearableSteps: null,
    wearableSleepMinutes: null,
    wearableActiveMinutes: null,
    wearableSyncedAt: null,
    lifeStageCheck: null,
    ...overrides,
  };
}

test("ranking: prontuário antes de exame antes de relato antes de literatura", () => {
  assert.ok(CONTEXT_TIER_RANK.T1_evolution < CONTEXT_TIER_RANK.T2_chart);
  assert.ok(CONTEXT_TIER_RANK.T3_exams < CONTEXT_TIER_RANK.T4_consultation);
  assert.ok(CONTEXT_TIER_RANK.T4_consultation < CONTEXT_TIER_RANK.T5_journal);
  assert.ok(CONTEXT_TIER_RANK.T5_journal < CONTEXT_TIER_RANK.T6_daily);
  assert.ok(CONTEXT_TIER_RANK.T6_daily < CONTEXT_TIER_RANK.T7_chat_history);
  assert.ok(CONTEXT_TIER_RANK.T7_chat_history < CONTEXT_TIER_RANK.T8_evidence);
});

test("tiers clínicos têm orçamento maior que os complementares", () => {
  assert.ok(CONTEXT_TIER_BUDGET.T1_evolution > CONTEXT_TIER_BUDGET.T5_journal);
  assert.ok(CONTEXT_TIER_BUDGET.T4_consultation > CONTEXT_TIER_BUDGET.T6_daily);
  assert.ok(CONTEXT_TIER_BUDGET.T8_evidence < CONTEXT_TIER_BUDGET.T1_evolution);
});

test("cabeçalho de tier é identificável pelo modelo", () => {
  const header = tierHeader("T4_consultation", "18/11");
  assert.match(header, /^\[T4/);
  assert.match(header, /18\/11/);
  assert.match(header, /Consulta gravada/);
});

test("regras do profissional proíbem promover relato a diagnóstico", () => {
  const rules = buildInformationHierarchyRules({
    audience: "professional",
    hasConsultationRecordings: true,
  });
  assert.match(rules, /T1/);
  assert.match(rules, /T8/);
  assert.match(rules, /\[P:\]/);
  assert.match(rules, /nunca trate relato/i);
  // A ordem explícita do produto precisa estar no texto, não só nos pesos.
  assert.match(rules, /Consulta gravada/);
  assert.match(rules, /Diretrizes/);
  assert.match(rules, /Laudos de exames/);
});

test("regras do paciente invertem o papel: orientação do profissional vence", () => {
  const rules = buildInformationHierarchyRules({ audience: "patient" });
  assert.match(rules, /profissional de saúde orientou/i);
  assert.match(rules, /não reescreve/i);
});

test("métricas: aderência hídrica, sono curto, Bristol e urina escura", () => {
  const rows: DailyHealthCheckView[] = [
    day({ day: "2026-11-10", waterMl: 1000, sleepMinutes: 300, sleepQuality: 2 }),
    day({
      day: "2026-11-11",
      waterMl: 3000,
      sleepMinutes: 480,
      sleepQuality: 4,
      bristolType: 1,
      urineColor: "dark",
    }),
    day({
      day: "2026-11-12",
      waterMl: 2000,
      bristolType: 7,
      urineColor: "amber",
      stoolColor: "black",
    }),
  ];
  const m = computeDailyHealthMetrics(rows);
  assert.equal(m.waterAvgMl, 2000);
  assert.equal(m.waterAdherencePct, 100);
  assert.equal(m.daysBelowHalfWater, 0);
  assert.equal(m.sleepAvgMinutes, 390);
  assert.equal(m.shortSleepNights, 1);
  assert.equal(m.bristolConstipatedDays, 1);
  assert.equal(m.bristolLooseDays, 1);
  assert.equal(m.darkUrineDays, 2);
  assert.deepEqual(m.stoolColorsFlagged, ["black"]);
});

test("métricas: sem dados não quebra e não inventa", () => {
  const m = computeDailyHealthMetrics([]);
  assert.equal(m.daysRecorded, 0);
  assert.equal(m.waterAvgMl, null);
  assert.equal(m.waterTargetMl, DEFAULT_WATER_TARGET_ML);
  assert.equal(m.sleepAvgMinutes, null);
});

test("bloco T6 deixa explícito que é aritmética, não diagnóstico", () => {
  const block = formatDailyHealthTierBlock([day({ waterMl: 500 })]);
  assert.match(block, /não é diagnóstico|não são diagnóstico/i);
  assert.match(block, /meta/);
});
