import { z } from "zod";

export const affiliateStoreSchema = z.enum([
  "amazon",
  "mercado_livre",
  "shopee",
  "pharmacy",
  "other",
]);
export type AffiliateStore = z.infer<typeof affiliateStoreSchema>;

export const offerQuerySchema = z.object({
  queries: z.array(z.string().min(1).max(200)).min(1).max(20),
  /**
   * Nunca buscar controlados / antimicrobianos com retenção via afiliado.
   * Providers devem respeitar este flag.
   */
  allowPrescriptionMeds: z.boolean().default(false),
});
export type OfferQuery = z.infer<typeof offerQuerySchema>;

export const offerResultSchema = z.object({
  store: affiliateStoreSchema,
  title: z.string().min(1).max(300),
  priceBrl: z.number().nonnegative(),
  currency: z.literal("BRL").default("BRL"),
  affiliateUrl: z.string().url().max(2000),
  merchantUrl: z.string().url().max(2000).optional(),
  imageUrl: z.string().url().max(2000).optional(),
  disclaimer: z
    .string()
    .max(500)
    .default(
      "Link de afiliado: a compra ocorre na loja parceira; a AI.Evolui não vende o produto.",
    ),
});
export type OfferResult = z.infer<typeof offerResultSchema>;

export interface AffiliateProvider {
  readonly id: AffiliateStore;
  /** true só quando credenciais/env do programa de afiliados estiverem ok. */
  isConfigured(): boolean;
  search(query: OfferQuery): Promise<OfferResult[]>;
}
