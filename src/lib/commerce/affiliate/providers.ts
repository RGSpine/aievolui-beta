import type { AffiliateProvider, OfferQuery, OfferResult } from "./types";

const DISCLAIMER =
  "Link de afiliado: a compra ocorre na loja parceira; a AI.Evolui não vende o produto.";

function stubProvider(id: AffiliateProvider["id"], envKey: string): AffiliateProvider {
  return {
    id,
    isConfigured() {
      return Boolean(process.env[envKey]?.trim());
    },
    async search(_query: OfferQuery): Promise<OfferResult[]> {
      // Onda 3: integrar APIs oficiais (Amazon PA-API / ML / Shopee Affiliates).
      return [];
    },
  };
}

export const amazonAffiliateProvider = stubProvider(
  "amazon",
  "AMAZON_ASSOCIATES_TAG",
);
export const mercadoLivreAffiliateProvider = stubProvider(
  "mercado_livre",
  "MERCADO_LIVRE_AFFILIATE_ID",
);
export const shopeeAffiliateProvider = stubProvider(
  "shopee",
  "SHOPEE_AFFILIATE_ID",
);
export const pharmacyAffiliateProvider = stubProvider(
  "pharmacy",
  "PHARMACY_AFFILIATE_ID",
);

export const DEFAULT_AFFILIATE_PROVIDERS: AffiliateProvider[] = [
  amazonAffiliateProvider,
  mercadoLivreAffiliateProvider,
  shopeeAffiliateProvider,
  pharmacyAffiliateProvider,
];

/** Mock determinístico para testes / demos locais. */
export function createMockAffiliateProvider(
  offers: OfferResult[],
): AffiliateProvider {
  return {
    id: "other",
    isConfigured: () => true,
    async search() {
      return offers.map((o) => ({
        ...o,
        disclaimer: o.disclaimer || DISCLAIMER,
      }));
    },
  };
}
