"use client";

import Link from "next/link";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PlanUsageWarning } from "@/lib/plan-usage-banner";

type Props = {
  warnings: PlanUsageWarning[];
  className?: string;
};

export function PlanUsageNearLimitBanner({ warnings, className }: Props) {
  if (warnings.length === 0) return null;

  const hasHardLimit = warnings.some((w) => w.atLimit);

  return (
    <div
      className={cn(
        "mb-6 rounded-xl border px-4 py-4 shadow-sm",
        hasHardLimit
          ? "border-amber-300 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/30"
          : "border-blue-200 bg-blue-50/80 dark:border-blue-900/50 dark:bg-blue-950/25",
        className,
      )}
      role="status"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <div
            className={cn(
              "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
              hasHardLimit
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-blue-500/15 text-blue-700 dark:text-blue-300",
            )}
          >
            {hasHardLimit ? (
              <AlertTriangle className="h-5 w-5" aria-hidden />
            ) : (
              <Sparkles className="h-5 w-5" aria-hidden />
            )}
          </div>
          <div className="space-y-2">
            {warnings.map((warning) => (
              <div key={warning.kind}>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {warning.title}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {warning.message}
                </p>
              </div>
            ))}
          </div>
        </div>
        <Button
          asChild
          size="sm"
          className="shrink-0 bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700"
        >
          <Link href="/dashboard/planos">Ver planos e fazer upgrade</Link>
        </Button>
      </div>
    </div>
  );
}
