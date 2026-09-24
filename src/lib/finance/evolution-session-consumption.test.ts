import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatEvolutionFinanceFollowUp,
  formatEvolutionSessionConsumptionMessage,
  type EvolutionSessionConsumptionSummary,
} from "./evolution-session-consumption";

const paid: EvolutionSessionConsumptionSummary = {
  consumed: true,
  serviceName: "RPG",
  sequence: 5,
  sessionCount: 8,
  pendingRemaining: 3,
  consumedAtIso: "2026-09-23T15:00:00.000Z",
  hasIncomePayment: true,
};

describe("formatEvolutionSessionConsumptionMessage", () => {
  it("descreve a N-ésima sessão do plano na data da evolução", () => {
    const text = formatEvolutionSessionConsumptionMessage(paid);
    assert.ok(text);
    assert.match(text, /Sessão 5 de 8/);
    assert.match(text, /RPG/);
    assert.match(text, /Restam 3 pendente/);
  });

  it("não formata quando não houve baixa", () => {
    assert.equal(
      formatEvolutionSessionConsumptionMessage({ consumed: false, reason: "sem plano" }),
      null,
    );
  });
});

describe("formatEvolutionFinanceFollowUp", () => {
  it("informa caixa já pago vs pendente", () => {
    assert.match(formatEvolutionFinanceFollowUp(paid) ?? "", /já pago/);
    assert.match(
      formatEvolutionFinanceFollowUp({ ...paid, hasIncomePayment: false }) ?? "",
      /pendente/,
    );
  });
});
