export {
  type AffiliateProvider,
  type AffiliateStore,
  type OfferQuery,
  type OfferResult,
  affiliateStoreSchema,
  offerQuerySchema,
  offerResultSchema,
} from "./types";
export { isAffiliateCompareEnabled } from "./feature-flag";
export {
  DEFAULT_AFFILIATE_PROVIDERS,
  amazonAffiliateProvider,
  mercadoLivreAffiliateProvider,
  shopeeAffiliateProvider,
  pharmacyAffiliateProvider,
  createMockAffiliateProvider,
} from "./providers";
export { searchAffiliateOffers } from "./search-offers";
