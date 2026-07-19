import type { PlanTier } from "@/lib/plan-tier";

/** Cookie httpOnly com o id do Intra User (perfil) ativo na sessão. */
export const INTRA_USER_COOKIE = "aievolui_intra_user";

/** Cor padrão do Intra User (agenda). */
export const DEFAULT_INTRA_USER_COLOR = "#2563EB";

/**
 * Paleta sugerida de cores para novos Intra Users (identificação na agenda).
 * Tons distintos e acessíveis; o usuário pode escolher qualquer HEX.
 */
export const INTRA_USER_COLOR_PALETTE = [
  "#2563EB", // azul
  "#DC2626", // vermelho
  "#059669", // verde
  "#D97706", // âmbar
  "#7C3AED", // roxo
  "#DB2777", // rosa
  "#0891B2", // ciano
  "#4B5563", // cinza
] as const;

/**
 * Máximo de Intra Users por plano (INCLUINDO o dono/ADMIN).
 * Consultório = 3, Clínica = 6. Planos individuais operam com 1 perfil (o titular).
 */
export function maxIntraUsersForPlan(tier: PlanTier): number {
  if (tier === "CONSULTORIO") return 3;
  if (tier === "CLINICA") return 6;
  return 1;
}

/** Planos de equipe suportam múltiplos Intra Users e seletor de perfil. */
export function planSupportsIntraUsers(tier: PlanTier): boolean {
  return tier === "CONSULTORIO" || tier === "CLINICA";
}

/** Valida um HEX #RRGGBB (7 caracteres). */
export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}
