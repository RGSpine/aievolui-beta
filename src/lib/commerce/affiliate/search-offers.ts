import { offerQuerySchema, type OfferResult } from "./types";
import { DEFAULT_AFFILIATE_PROVIDERS } from "./providers";

/**
 * Orquestra providers de afiliado. Sem checkout, sem carrinho próprio.
 * Controlados / Anvisa: `allowPrescriptionMeds` permanece false por padrão.
 */
export async function searchAffiliateOffers(
  raw: unknown,
  providers = DEFAULT_AFFILIATE_PROVIDERS,
): Promise<OfferResult[]> {
  const parsed = offerQuerySchema.safeParse(raw);
  if (!parsed.success) return [];

  if (parsed.data.allowPrescriptionMeds) {
    // Guardrail: nunca ampliar automaticamente — Onda 3 + jurídico.
    return [];
  }

  const configured = providers.filter((p) => p.isConfigured());
  if (configured.length === 0) return [];

  const batches = await Promise.all(
    configured.map((provider) => provider.search(parsed.data)),
  );
  const flat = batches.flat();

  // Ranking simples: menor preço primeiro; empate por título.
  return flat.sort((a, b) => {
    if (a.priceBrl !== b.priceBrl) return a.priceBrl - b.priceBrl;
    return a.title.localeCompare(b.title, "pt-BR");
  });
}
