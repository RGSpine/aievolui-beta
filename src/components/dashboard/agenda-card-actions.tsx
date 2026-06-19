import type { ReactNode } from "react";

/** Botões legíveis sobre fundos coloridos da agenda (claro e escuro). */
export const agendaCardActionBtnClass =
  "bg-white text-slate-900 border border-slate-300 shadow-sm hover:bg-slate-50 " +
  "dark:bg-white dark:text-slate-900 dark:border-slate-300 dark:hover:bg-slate-100 " +
  "!inline-flex !h-auto min-h-8 w-full max-w-full min-w-0 !justify-start !whitespace-normal " +
  "px-2.5 py-2 text-xs font-medium shrink";

/** Ícone + texto alinhados ao centro vertical do bloco (suporta quebra de linha). */
export function AgendaCardButtonLabel({
  icon,
  children,
}: {
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="flex w-full items-center gap-2 text-left">
      {icon ? (
        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">{icon}</span>
      ) : null}
      <span className="min-w-0 flex-1 text-left leading-tight">{children}</span>
    </span>
  );
}
