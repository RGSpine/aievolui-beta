import type { ReactNode } from "react";

const agendaOutlineColors =
  "bg-white text-slate-900 border border-slate-300 shadow-sm hover:bg-slate-50 " +
  "dark:bg-white dark:text-slate-900 dark:border-slate-300 dark:hover:bg-slate-100";

/**
 * Botões outline nos cards do topo da agenda (marcação manual, Google, relatórios).
 * Texto centralizado com quebra de linha dentro da caixa.
 */
export const agendaTopOutlineBtnClass =
  `${agendaOutlineColors} ` +
  "!inline-flex h-auto min-h-9 w-full min-w-0 shrink items-center justify-center " +
  "!whitespace-normal text-center break-words px-2.5 py-2 text-xs leading-snug font-medium";

/** Botões de ação nos cards da semana (colunas estreitas). */
export const agendaCardActionBtnClass =
  `${agendaOutlineColors} ` +
  "!inline-flex !h-auto min-h-9 w-full max-w-full min-w-0 shrink " +
  "!items-center !justify-center !whitespace-normal overflow-hidden text-center " +
  "px-2 py-1.5 text-[11px] leading-snug font-medium";

/** Ícone acima do texto para caber em colunas estreitas sem vazar da caixa. */
export function AgendaCardButtonLabel({
  icon,
  children,
}: {
  icon?: ReactNode;
  children: ReactNode;
}) {
  if (icon) {
    return (
      <span className="flex w-full min-w-0 flex-col items-center justify-center gap-0.5">
        <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">{icon}</span>
        <span className="w-full min-w-0 break-words text-center leading-tight">{children}</span>
      </span>
    );
  }

  return (
    <span className="block w-full min-w-0 break-words text-center leading-tight">{children}</span>
  );
}

/** Badge compacto para colunas estreitas da agenda semanal. */
export const agendaWeekBadgeClass =
  "max-w-full whitespace-normal text-center text-[9px] leading-tight px-1.5 py-0.5";
