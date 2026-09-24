/**
 * Ponte Evolução → Serviços/Fiscal → Consultório Financeiro.
 * Tipos e textos — sem Prisma (usado também na UI da Nova Evolução).
 */

export type EvolutionSessionConsumptionSummary = {
  consumed: boolean;
  reason?: string;
  sessionId?: string;
  purchaseId?: string;
  patientId?: string;
  serviceName?: string;
  sequence?: number;
  sessionCount?: number;
  pendingRemaining?: number;
  consumedAtIso?: string;
  hasIncomePayment?: boolean;
};

export function formatEvolutionSessionConsumptionMessage(
  summary: EvolutionSessionConsumptionSummary,
): string | null {
  if (!summary.consumed || !summary.sequence || !summary.sessionCount) {
    return null;
  }
  const dateLabel = summary.consumedAtIso
    ? new Date(summary.consumedAtIso).toLocaleDateString("pt-BR")
    : null;
  const service = summary.serviceName ? ` de «${summary.serviceName}»` : "";
  const when = dateLabel ? ` em ${dateLabel}` : "";
  const remaining =
    summary.pendingRemaining != null
      ? ` Restam ${summary.pendingRemaining} pendente(s).`
      : "";
  return `Sessão ${summary.sequence} de ${summary.sessionCount}${service} marcada${when}.${remaining}`;
}

export function formatEvolutionFinanceFollowUp(
  summary: EvolutionSessionConsumptionSummary,
): string | null {
  if (!summary.consumed) return null;
  if (summary.hasIncomePayment) {
    return "Plano já pago no Consultório Financeiro — a baixa aparece em Serviços/Fiscal.";
  }
  return "Pagamento do plano ainda pendente no caixa. Registre a entrada no Consultório Financeiro ou em Serviços/Fiscal.";
}
