"use client";

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  slotLabel: string;
  patientName: string;
  className?: string;
};

export function AppointmentEvolutionContextBanner({
  slotLabel,
  patientName,
  className,
}: Props) {
  return (
    <div
      className={cn(
        "mb-6 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 dark:border-blue-400/30 dark:bg-blue-500/15",
        className,
      )}
      role="status"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-blue-800 dark:text-blue-200">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
            Marcação: {slotLabel}
          </p>
          <p className="mt-1 text-sm text-blue-900/90 dark:text-blue-100/90">
            Paciente: <span className="font-medium">{patientName}</span>
          </p>
          <p className="mt-1 text-xs text-blue-800/80 dark:text-blue-200/80">
            A evolução será vinculada a este horário na agenda.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 border-blue-400/50 bg-white/80 text-blue-800 hover:bg-white dark:border-blue-400/40 dark:bg-slate-900/60 dark:text-blue-100"
          asChild
        >
          <Link href="/dashboard/agenda">Voltar à agenda</Link>
        </Button>
      </div>
    </div>
  );
}
