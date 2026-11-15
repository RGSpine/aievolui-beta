import test from "node:test";
import assert from "node:assert/strict";
import { searchAffiliateOffers } from "./search-offers";
import { createMockAffiliateProvider } from "./providers";

test("searchAffiliateOffers: sem providers configurados retorna []", async () => {
  const out = await searchAffiliateOffers(
    { queries: ["fralda"] },
    [
      {
        id: "amazon",
        isConfigured: () => false,
        search: async () => [],
      },
    ],
  );
  assert.deepEqual(out, []);
});

test("searchAffiliateOffers: ordena por preço e bloqueia allowPrescriptionMeds", async () => {
  const mock = createMockAffiliateProvider([
    {
      store: "amazon",
      title: "Item B",
      priceBrl: 40,
      currency: "BRL",
      affiliateUrl: "https://example.com/b",
      disclaimer: "afiliado",
    },
    {
      store: "mercado_livre",
      title: "Item A",
      priceBrl: 20,
      currency: "BRL",
      affiliateUrl: "https://example.com/a",
      disclaimer: "afiliado",
    },
  ]);
  const sorted = await searchAffiliateOffers({ queries: ["vitamina"] }, [mock]);
  assert.equal(sorted[0]?.title, "Item A");
  assert.equal(sorted[1]?.title, "Item B");

  const blocked = await searchAffiliateOffers(
    { queries: ["remedio"], allowPrescriptionMeds: true },
    [mock],
  );
  assert.deepEqual(blocked, []);
});
