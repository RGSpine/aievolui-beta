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

/** Cadastro ainda sem plano pago escolhido (não é Básico ativo). */
export function isPendingCheckoutPlan(plan: string | null | undefined): boolean {
  return (plan ?? "").trim().toUpperCase() === "PENDING";
}

/**
 * Novo cadastro (ou churn) sem assinatura Stripe: bloqueia o produto até escolher
 * plano e concluir o checkout. `plan=PENDING` também força o gate mesmo se o flag
 * `basicoCheckoutRequired` estiver inconsistente.
 */
export function needsBasicoCheckout(user: {
  basicoCheckoutRequired: boolean;
  stripeSubscriptionId: string | null;
  isInfluencer: boolean;
  plan?: string | null;
}): boolean {
  if (user.isInfluencer) return false;
  if (user.stripeSubscriptionId) return false;
  if (isPendingCheckoutPlan(user.plan)) return true;
  return user.basicoCheckoutRequired;
}

/** Conta com login criado mas sem assinatura Stripe concluída. */
export function isAwaitingPaidCheckout(user: {
  basicoCheckoutRequired: boolean;
  stripeSubscriptionId: string | null;
  isInfluencer: boolean;
  plan?: string | null;
}): boolean {
  return needsBasicoCheckout(user);
}

/** Limites zerados enquanto o checkout obrigatório não for concluído. */
export const PENDING_CHECKOUT_LIMITS = {
  maxEvolutions: 0,
  maxPatients: 0,
  maxAudioMinutes: 0,
  canAnalyzeImages: false,
} as const;
