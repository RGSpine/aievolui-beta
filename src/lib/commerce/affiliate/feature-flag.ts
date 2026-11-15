/**
 * Feature flag do comparador de afiliados (Onda 3).
 * Ative com AFFILIATE_COMPARE_ENABLED=1 — default off.
 */
export function isAffiliateCompareEnabled(): boolean {
  const raw = process.env.AFFILIATE_COMPARE_ENABLED?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}
