"use client";

import type { PlanSegment } from "@/lib/plan-tier";

type Props = {
  segment: PlanSegment;
  isAnnual: boolean;
  onSegmentChange: (segment: PlanSegment) => void;
  onBillingChange: (isAnnual: boolean) => void;
  className?: string;
};

function toggleButtonClass(active: boolean): string {
  return active
    ? "bg-white text-slate-900 shadow dark:bg-slate-700 dark:text-slate-100"
    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100";
}

export function PlanBillingToggles({
  segment,
  isAnnual,
  onSegmentChange,
  onBillingChange,
  className,
}: Props) {
  return (
    <div className={className ?? "space-y-4"}>
      <div className="inline-flex items-center gap-3 rounded-lg bg-slate-200 p-1.5 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => onSegmentChange("INDIVIDUAL")}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${toggleButtonClass(segment === "INDIVIDUAL")}`}
        >
          Individual
        </button>
        <button
          type="button"
          onClick={() => onSegmentChange("CLINICA")}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${toggleButtonClass(segment === "CLINICA")}`}
        >
          Clínica
        </button>
      </div>

      <div className="inline-flex items-center gap-3 rounded-lg bg-slate-200 p-1.5 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => onBillingChange(false)}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${toggleButtonClass(!isAnnual)}`}
        >
          Mensal
        </button>
        <button
          type="button"
          onClick={() => onBillingChange(true)}
          className={`relative rounded-md px-4 py-2 text-sm font-medium transition-colors ${toggleButtonClass(isAnnual)}`}
        >
          Anual
          <span className="absolute -top-1 -right-1 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
            -20%
          </span>
        </button>
      </div>
    </div>
  );
}
