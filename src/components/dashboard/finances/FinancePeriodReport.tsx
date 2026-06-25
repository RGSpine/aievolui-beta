"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getFinancePeriodReport } from "@/app/actions/clinic-finances";
import type { FinancePeriodReport as ReportData } from "@/app/actions/clinic-finances";
import { FINANCE_PERIOD_PRESETS, type FinancePeriodPreset } from "@/lib/finance/period";
import { formatBrlFromCents, METHOD_PT } from "./finance-format";
import { financeOutlineBtnClass } from "./finance-outline-btn";

const PRESET_LABEL: Record<FinancePeriodPreset, string> = {
  DAY: "Dia",
  WEEK: "Semana",
  MONTH: "Mês",
  QUARTER: "Trimestre",
  SEMESTER: "Semestre",
  YEAR: "Ano",
};

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) {
    return <span className="text-xs text-slate-400">— sem base anterior</span>;
  }
  const up = pct >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
      )}
    >
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? "+" : ""}
      {pct}% vs período anterior
    </span>
  );
}

export function FinancePeriodReport({ reloadKey = 0 }: { reloadKey?: number }) {
  const [preset, setPreset] = useState<FinancePeriodPreset>("MONTH");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getFinancePeriodReport({ preset, offset });
      if (!res.success || !res.data) {
        toast.error(res.success ? "Relatório indisponível." : res.error);
        return;
      }
      setReport(res.data);
    } finally {
      setLoading(false);
    }
  }, [preset, offset]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const totals = report?.totals;
  const maxBar = report
    ? Math.max(1, ...report.timeseries.map((t) => Math.max(t.incomeCents, t.expenseCents)))
    : 1;

  return (
    <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
      <CardHeader>
        <CardTitle>Relatório por período</CardTitle>
        <CardDescription>
          Entrada bruta, despesas (fixas + variáveis) e total líquido. Escolha o intervalo e navegue entre períodos.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Seletor de período */}
        <div className="flex flex-wrap items-center gap-2">
          {FINANCE_PERIOD_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPreset(p);
                setOffset(0);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition",
                preset === p
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
              )}
            >
              {PRESET_LABEL[p]}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={financeOutlineBtnClass}
            onClick={() => setOffset((o) => o - 1)}
          >
            <ChevronLeft className="h-4 w-4" /> Anterior
          </Button>
          <div className="text-center">
            <p className="text-sm font-semibold">{report?.label ?? "—"}</p>
            {loading && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin" /> atualizando
              </span>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={financeOutlineBtnClass}
            disabled={offset >= 0}
            onClick={() => setOffset((o) => Math.min(0, o + 1))}
          >
            Próximo <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Cartões */}
        {totals && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/30">
              <p className="text-xs uppercase tracking-wide text-emerald-700/80 dark:text-emerald-400/80">
                Entrada bruta
              </p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {formatBrlFromCents(totals.grossIncomeCents)}
              </p>
              <DeltaBadge pct={report.previous.grossDeltaPct} />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-xs uppercase tracking-wide text-slate-500">Despesa fixa</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                {formatBrlFromCents(totals.fixedExpenseCents)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-xs uppercase tracking-wide text-slate-500">Despesa variável</p>
              <p className="text-xl font-bold text-red-700 dark:text-red-400">
                {formatBrlFromCents(totals.variableExpenseCents)}
              </p>
            </div>
            <div
              className={cn(
                "rounded-xl border p-4",
                totals.netCents >= 0
                  ? "border-indigo-200 bg-indigo-50 dark:border-indigo-500/30 dark:bg-indigo-950/30"
                  : "border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-950/30",
              )}
            >
              <p className="text-xs uppercase tracking-wide text-slate-500">Total líquido</p>
              <p
                className={cn(
                  "text-xl font-bold",
                  totals.netCents >= 0
                    ? "text-indigo-700 dark:text-indigo-300"
                    : "text-orange-700 dark:text-orange-400",
                )}
              >
                {formatBrlFromCents(totals.netCents)}
              </p>
              <DeltaBadge pct={report.previous.netDeltaPct} />
            </div>
          </div>
        )}

        {/* Mini-gráfico de série temporal */}
        {report && report.timeseries.length > 0 && (
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-slate-500">
              Evolução no período (verde = receita · vermelho = despesa)
            </p>
            <div className="flex items-end gap-1 overflow-x-auto pb-2" style={{ minHeight: 88 }}>
              {report.timeseries.map((t) => (
                <div key={t.key} className="flex min-w-[18px] flex-1 flex-col items-center gap-1">
                  <div className="flex h-16 items-end gap-0.5">
                    <div
                      className="w-2 rounded-t bg-emerald-500"
                      style={{ height: `${Math.round((t.incomeCents / maxBar) * 100)}%` }}
                      title={`Receita: ${formatBrlFromCents(t.incomeCents)}`}
                    />
                    <div
                      className="w-2 rounded-t bg-red-400"
                      style={{ height: `${Math.round((t.expenseCents / maxBar) * 100)}%` }}
                      title={`Despesa: ${formatBrlFromCents(t.expenseCents)}`}
                    />
                  </div>
                  <span className="whitespace-nowrap text-[10px] text-slate-400">{t.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quebras */}
        {report && (report.byCategory.length > 0 || report.topPatients.length > 0) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {report.byCategory.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Por categoria</p>
                <ul className="space-y-1 text-sm">
                  {report.byCategory.slice(0, 6).map((c) => (
                    <li key={c.category} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-700 dark:text-slate-300">{c.category}</span>
                      <span className="font-medium">
                        {c.expenseCents > 0
                          ? `- ${formatBrlFromCents(c.expenseCents)}`
                          : formatBrlFromCents(c.incomeCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {report.topPatients.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                  Pacientes que mais geraram receita
                </p>
                <ul className="space-y-1 text-sm">
                  {report.topPatients.map((p) => (
                    <li key={p.patientId} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-700 dark:text-slate-300">{p.name}</span>
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        {formatBrlFromCents(p.incomeCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {report && report.byMethod.length > 0 && (
          <p className="text-xs text-slate-500">
            Recebido por:{" "}
            {report.byMethod
              .filter((m) => m.incomeCents > 0)
              .map((m) => `${METHOD_PT[m.method]} ${formatBrlFromCents(m.incomeCents)}`)
              .join(" · ") || "—"}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
