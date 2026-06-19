"use client";

import Link from "next/link";
import { Wallet } from "lucide-react";
import { formatBrlFromCents } from "@/components/dashboard/finances/finance-format";
import type { AgendaFinanceProjection } from "@/lib/agenda-finance-projection";
import { cn } from "@/lib/utils";

type Props = {
  projection: AgendaFinanceProjection;
  className?: string;
  /** Coluna única e tipografia menor — card estreito no topo da agenda */
  compact?: boolean;
  /** Oculta título/link quando o card pai já tem cabeçalho */
  hideHeader?: boolean;
  /** Sem borda/fundo próprios — conteúdo dentro de outro Card */
  embedded?: boolean;
};

export function AgendaFinanceProjectionSummary({
  projection,
  className,
  compact = false,
  hideHeader = false,
  embedded = false,
}: Props) {
  const hasCash =
    projection.scheduledCashCents > 0 ||
    projection.completedCashCents > 0 ||
    projection.scheduledCashCount > 0 ||
    projection.completedCashCount > 0;
  const hasPlan =
    projection.planScheduledCount > 0 || projection.planCompletedCount > 0;

  if (!hasCash && !hasPlan) {
    return (
      <div
        className={cn(
          embedded
            ? "text-xs text-slate-500"
            : "rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-500",
          className,
        )}
      >
        Sem valores nas marcações desta semana. Defina preço ao criar consultas ou vincule sessões de{" "}
        <Link href="/dashboard/finances" className="underline underline-offset-2">
          tratamento/plano
        </Link>
        .
      </div>
    );
  }

  return (
    <div
      className={cn(
        embedded
          ? "text-xs"
          : "rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800/50",
        className,
      )}
    >
      {!hideHeader && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
            <Wallet className="h-4 w-4 shrink-0" aria-hidden />
            Projeção financeira da semana
          </p>
          <Link
            href="/dashboard/finances"
            className="text-xs text-blue-600 hover:underline dark:text-blue-400"
          >
            Financeiro
          </Link>
        </div>
      )}

      <div className={cn("grid gap-2 text-xs", !compact && "sm:grid-cols-2")}>
        {hasCash && (
          <>
            <div>
              <p className="text-slate-500">A receber (consultas/retornos agendados)</p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {formatBrlFromCents(projection.scheduledCashCents)}
                <span className="font-normal text-slate-500">
                  {" "}
                  · {projection.scheduledCashCount} marcação
                  {projection.scheduledCashCount === 1 ? "" : "ões"}
                </span>
              </p>
            </div>
            <div>
              <p className="text-slate-500">Realizado (consultas/retornos)</p>
              <p className="font-semibold text-green-700 dark:text-green-300">
                {formatBrlFromCents(projection.completedCashCents)}
                <span className="font-normal text-slate-500">
                  {" "}
                  · {projection.completedCashCount} marcação
                  {projection.completedCashCount === 1 ? "" : "ões"}
                </span>
              </p>
            </div>
          </>
        )}

        {hasPlan && (
          <div className={cn(hasCash && !compact && "sm:col-span-2")}>
            <p className="text-slate-500">Tratamento/plano na agenda</p>
            <p className="font-medium text-slate-800 dark:text-slate-100">
              {projection.planScheduledCount} agendada
              {projection.planScheduledCount === 1 ? "" : "s"}
              {projection.planScheduledValueCents > 0 && (
                <> ({formatBrlFromCents(projection.planScheduledValueCents)} em sessões)</>
              )}
              {projection.planCompletedCount > 0 && (
                <>
                  {" "}
                  · {projection.planCompletedCount} realizada
                  {projection.planCompletedCount === 1 ? "" : "s"}
                </>
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Valor do pacote costuma já estar no financeiro na venda; aqui é referência por sessão
              agendada.
            </p>
          </div>
        )}
      </div>

      {projection.pendingConfirmationCount > 0 && (
        <p className="mt-2 text-[11px] text-yellow-800 dark:text-yellow-300">
          {projection.pendingConfirmationCount} marcação(ões) ainda sem confirmar (amarelo).
        </p>
      )}

      {hasCash && (
        <p className="mt-2 text-[11px] text-slate-500 border-t border-slate-200 dark:border-slate-700 pt-2">
          Total previsto da semana (consultas + retornos):{" "}
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {formatBrlFromCents(projection.weekTotalCashCents)}
          </span>
        </p>
      )}
    </div>
  );
}
