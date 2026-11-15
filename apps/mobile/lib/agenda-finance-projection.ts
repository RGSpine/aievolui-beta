/** Projeção financeira da semana (espelha `src/lib/agenda-finance-projection.ts`, sem Luxon). */

export type AgendaProjectionInput = {
  startAt: string;
  status: string;
  visitKind?: string | null;
  priceCents?: number | null;
  confirmationStatus?: string;
};

export type AgendaFinanceProjection = {
  scheduledCashCents: number;
  scheduledCashCount: number;
  completedCashCents: number;
  completedCashCount: number;
  planScheduledCount: number;
  planScheduledValueCents: number;
  planCompletedCount: number;
  planCompletedValueCents: number;
  pendingConfirmationCount: number;
  weekTotalCashCents: number;
};

function valueCents(priceCents: number | null | undefined): number {
  if (priceCents == null || !Number.isFinite(priceCents) || priceCents < 0) return 0;
  return priceCents;
}

function isCashVisit(visitKind: string | null | undefined): boolean {
  return visitKind === "UNIQUE_CONSULTATION" || visitKind === "RETURN" || !visitKind;
}

function isPlanVisit(visitKind: string | null | undefined): boolean {
  return visitKind === "TREATMENT_PLAN";
}

export function buildAgendaFinanceProjection(
  rows: AgendaProjectionInput[],
): AgendaFinanceProjection {
  let scheduledCashCents = 0;
  let scheduledCashCount = 0;
  let completedCashCents = 0;
  let completedCashCount = 0;
  let planScheduledCount = 0;
  let planScheduledValueCents = 0;
  let planCompletedCount = 0;
  let planCompletedValueCents = 0;
  let pendingConfirmationCount = 0;

  for (const row of rows) {
    if (row.status === "CANCELLED" || row.status === "NO_SHOW") continue;
    const cents = valueCents(row.priceCents);

    if (
      row.status === "SCHEDULED" &&
      row.confirmationStatus === "PENDING_CONFIRMATION"
    ) {
      pendingConfirmationCount += 1;
    }

    if (isPlanVisit(row.visitKind)) {
      if (row.status === "SCHEDULED") {
        planScheduledCount += 1;
        planScheduledValueCents += cents;
      } else if (row.status === "COMPLETED") {
        planCompletedCount += 1;
        planCompletedValueCents += cents;
      }
      continue;
    }

    if (isCashVisit(row.visitKind)) {
      if (row.status === "SCHEDULED") {
        scheduledCashCents += cents;
        scheduledCashCount += 1;
      } else if (row.status === "COMPLETED") {
        completedCashCents += cents;
        completedCashCount += 1;
      }
    }
  }

  return {
    scheduledCashCents,
    scheduledCashCount,
    completedCashCents,
    completedCashCount,
    planScheduledCount,
    planScheduledValueCents,
    planCompletedCount,
    planCompletedValueCents,
    pendingConfirmationCount,
    weekTotalCashCents: scheduledCashCents + completedCashCents,
  };
}

export function formatBrlFromCents(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
