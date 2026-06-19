import test from "node:test";
import assert from "node:assert/strict";
import { envelopeFromModelOutput } from "./office-finance-ai-extract";

test("envelopeFromModelOutput extrai catálogo de PDF/serviço", () => {
  const env = envelopeFromModelOutput(
    {
      recordType: "catalog_service",
      professionalServiceGuess: "Fisioterapia",
      serviceDescriptionGuess: "Sessão 50 min",
      agreedAmountReais: 180,
      confidenceOverall: 0.9,
    },
    [],
    [],
  );
  assert.equal(env.suggestedCatalog?.name, "Fisioterapia");
  assert.equal(env.suggestedCatalog?.defaultPriceCents, 18000);
  assert.equal(env.suggestedCatalog?.description, "Sessão 50 min");
});

test("envelopeFromModelOutput extrai gasto fixo recorrente", () => {
  const env = envelopeFromModelOutput(
    {
      recordType: "recurring_expense",
      recurringNameGuess: "Aluguel da sala",
      categoryGuess: "aluguel",
      agreedAmountReais: 1200,
      frequencyGuess: "MONTHLY",
      anchorDayGuess: 5,
      paymentMethodGuess: "PIX",
      confidenceOverall: 0.85,
    },
    [],
    [],
  );
  assert.equal(env.suggestedRecurring?.name, "Aluguel da sala");
  assert.equal(env.suggestedRecurring?.amountCents, 120000);
  assert.equal(env.suggestedRecurring?.frequency, "MONTHLY");
});
