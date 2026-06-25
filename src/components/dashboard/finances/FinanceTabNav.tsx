"use client";

import { cn } from "@/lib/utils";
import { FINANCE_TABS, type FinanceTabId } from "./finance-tab-types";

export function FinanceTabNav({
  active,
  onChange,
}: {
  active: FinanceTabId;
  onChange: (tab: FinanceTabId) => void;
}) {
  return (
    <nav
      className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      aria-label="Secções do consultório financeiro"
    >
      {FINANCE_TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "min-w-[5.5rem] shrink-0 rounded-lg px-3 py-2.5 text-sm font-medium transition sm:px-4",
            active === tab.id
              ? "bg-emerald-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
          )}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
