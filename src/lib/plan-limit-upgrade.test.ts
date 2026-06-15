import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectPlanLimitKindFromError,
  getPlanLimitUpgradeCopy,
  suggestedUpgradePlan,
} from "./plan-limit-upgrade";

describe("plan-limit-upgrade", () => {
  it("FREE sobe para Starter; Starter sobe para Pro", () => {
    assert.equal(suggestedUpgradePlan("FREE"), "STARTER");
    assert.equal(suggestedUpgradePlan("STARTER"), "PRO");
  });

  it("detecta tipo de limite a partir da mensagem do servidor", () => {
    assert.equal(
      detectPlanLimitKindFromError("Limite de evoluções atingido. Faça upgrade."),
      "evolutions",
    );
    assert.equal(
      detectPlanLimitKindFromError("Limite de pacientes atingido."),
      "patients",
    );
  });

  it("mensagem de evoluções menciona PDF quando aplicável", () => {
    const copy = getPlanLimitUpgradeCopy("evolutions", "FREE", {
      pdfGenerated: true,
    });
    assert.match(copy.message, /PDF foi gerado/);
    assert.match(copy.message, /Starter/);
  });

  it("mensagem de documentos cita limite Free e upgrade", () => {
    const copy = getPlanLimitUpgradeCopy("documents", "FREE");
    assert.match(copy.message, /5 documentos/);
    assert.equal(copy.targetPlan, "STARTER");
  });
});
