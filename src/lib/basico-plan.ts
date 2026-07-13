/** Configuração comercial e migração do plano Básico (Fase 2). */

export const BASICO_TRIAL_DAYS = 14;
export const LEGACY_FREE_GRACE_DAYS = 7;

export const BASICO_PRICING = {
  monthly: "18,90",
  annualPerMonth: "15,12",
  annualTotal: "181,44",
} as const;

export const LEGACY_FREE_SUNSET_COPY =
  "O AI.Evolui está crescendo! Para continuarmos oferecendo a melhor inteligência artificial e um tempo maior de gravação (agora 2 minutos!), nosso plano gratuito passará a ser o Plano Básico. Você tem mais 7 dias de acesso livre. Após esse período, basta cadastrar seu cartão para assinar por apenas R$ 18,90/mês (ou R$ 15,12/mês no plano anual) e você ainda ganha +14 dias de teste grátis!";

export type LegacyFreeMigrationUser = {
  plan: string | null;
  stripeSubscriptionId: string | null;
  isInfluencer: boolean;
  basicoCheckoutRequired: boolean;
  legacyFreeSunsetNoticeSentAt: Date | null;
  legacyFreeSunsetEndsAt: Date | null;
};

/** Usuário da base legada: Básico sem assinatura Stripe e sem fluxo de checkout obrigatório. */
export function isLegacyFreeUser(user: LegacyFreeMigrationUser): boolean {
  if (user.isInfluencer) return false;
  if (user.basicoCheckoutRequired) return false;
  if (user.stripeSubscriptionId) return false;
  const plan = (user.plan ?? "BASICO").trim().toUpperCase();
  return plan === "BASICO" || plan === "FREE";
}

export function legacyFreeGraceDaysRemaining(endsAt: Date | null | undefined): number | null {
  if (!endsAt) return null;
  const ms = endsAt.getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

export function isLegacyFreeGraceExpired(user: LegacyFreeMigrationUser): boolean {
  if (!isLegacyFreeUser(user)) return false;
  if (!user.legacyFreeSunsetEndsAt) return false;
  return user.legacyFreeSunsetEndsAt.getTime() <= Date.now();
}

/**
 * Banner in-app para free legado — não depende do e-mail ter sido enviado.
 * Some enquanto o usuário é legado e a janela de graça ainda não expirou
 * (ou ainda não foi iniciada; nesse caso o gate inicia a contagem no 1º acesso).
 */
export function shouldShowLegacyFreeSunsetBanner(user: LegacyFreeMigrationUser): boolean {
  if (!isLegacyFreeUser(user)) return false;
  if (!user.legacyFreeSunsetEndsAt) return true;
  return user.legacyFreeSunsetEndsAt.getTime() > Date.now();
}

export function needsBasicoCheckout(user: {
  basicoCheckoutRequired: boolean;
  stripeSubscriptionId: string | null;
  isInfluencer: boolean;
}): boolean {
  if (user.isInfluencer) return false;
  if (!user.basicoCheckoutRequired) return false;
  return !user.stripeSubscriptionId;
}
