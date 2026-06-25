import test from "node:test";
import assert from "node:assert/strict";
import {
  envelopeFromModelOutput,
  extractCatalogItemsFromJson,
  normalizeOfficeFinanceModelJson,
  officeFinanceModelOutputSchema,
} from "./office-finance-ai-extract";

test("normalizeOfficeFinanceModelJson aceita valor pt-BR e recordType alias", () => {
  const normalized = normalizeOfficeFinanceModelJson(
    {
      recordType: "catalog",
      name: "Fisioterapia",
      valor: "R$ 180,00",
      serviceDescriptionGuess: "Sessão 50 min",
    },
    "catalog",
  );
  const parsed = officeFinanceModelOutputSchema.safeParse(normalized);
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.equal(parsed.data.recordType, "catalog_service");
  assert.equal(parsed.data.professionalServiceGuess, "Fisioterapia");
  assert.equal(parsed.data.agreedAmountReais, 180);
  assert.equal(parsed.data.confidenceOverall, 0.55);
});

test("normalizeOfficeFinanceModelJson extrai primeiro item de array de serviços", () => {
  const normalized = normalizeOfficeFinanceModelJson(
    {
      services: [
        { nome: "Consulta", preco: 300 },
        { nome: "Retorno", preco: 150 },
      ],
      confidenceOverall: "0.9",
    },
    "catalog",
  );
  const parsed = officeFinanceModelOutputSchema.safeParse(normalized);
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.equal(parsed.data.recordType, "catalog_service");
  assert.equal(parsed.data.professionalServiceGuess, "Consulta");
  assert.equal(parsed.data.agreedAmountReais, 300);
  assert.match(parsed.data.narrativeSummaryPt ?? "", /Retorno/);
});

test("extractCatalogItemsFromJson lê array de serviços do PDF", () => {
  const items = extractCatalogItemsFromJson({
    services: [
      { nome: "Consulta", preco: 300 },
      { nome: "Retorno", valor: "150,00" },
    ],
  });
  assert.equal(items.length, 2);
  assert.equal(items[0]?.name, "Consulta");
  assert.equal(items[0]?.defaultPriceCents, 30000);
  assert.equal(items[1]?.defaultPriceCents, 15000);
});

test("envelopeFromModelOutput inclui suggestedCatalogItems", () => {
  const env = envelopeFromModelOutput(
    {
      recordType: "catalog_service",
      professionalServiceGuess: "Fisioterapia",
      agreedAmountReais: 180,
      confidenceOverall: 0.9,
    },
    [],
    [],
    [{ name: "Pilates", description: null, defaultPriceCents: 20000 }],
  );
  assert.equal(env.suggestedCatalogItems.length, 2);
  assert.equal(env.suggestedCatalogItems[0]?.name, "Fisioterapia");
});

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
