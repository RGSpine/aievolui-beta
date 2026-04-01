"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListTree } from "lucide-react";
import { cn } from "@/lib/utils";

interface PatientClinicalCaseHighlightsProps {
  bullets: string[] | null;
  className?: string;
}

export function PatientClinicalCaseHighlights({
  bullets,
  className,
}: PatientClinicalCaseHighlightsProps) {
  const hasBullets = bullets && bullets.length > 0;

  return (
    <Card
      className={cn(
        "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 border-l-4 border-l-teal-600 mb-8 scroll-mt-24",
        className
      )}
    >
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2 text-slate-900 dark:text-slate-100">
          <ListTree className="h-5 w-5 text-teal-600" />
          Tópicos principais do caso
        </CardTitle>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Panorama clínico sucinto ao longo das evoluções — gerado junto ao
          resumo clínico (botão Atualizar ou após novas evoluções).
        </p>
      </CardHeader>
      <CardContent>
        {hasBullets ? (
          <ul className="space-y-2 text-sm text-slate-800 dark:text-slate-200">
            {bullets!.map((line, i) => (
              <li
                key={`${i}-${line.slice(0, 24)}`}
                className="flex gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 px-3 py-2 border border-slate-200/80 dark:border-slate-700"
              >
                <span
                  className="mt-0.5 shrink-0 font-medium text-teal-600 dark:text-teal-400"
                  aria-hidden
                >
                  {i + 1}.
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ainda não há tópicos listados. Atualize o resumo clínico (botão no
            card abaixo) ou registre evoluções para que a IA extraia os fatores
            principais deste caso.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
