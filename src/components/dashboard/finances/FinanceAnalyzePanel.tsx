"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  getFinancePeriodReport,
  listFinancialTransactions,
  summarizeFinancialPeriod,
} from "@/app/actions/clinic-finances";
import type { FinancePeriodReport as ReportData } from "@/app/actions/clinic-finances";
import { FINANCE_PERIOD_PRESETS, type FinancePeriodPreset } from "@/lib/finance/period";
import type { FinancialTransactionKind, FinancialTransactionMethod } from "@prisma/client";
import { formatBrlFromCents, METHOD_PT } from "./finance-format";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import { inclusiveEndFromExclusiveUtc, toDateInputLocal } from "./finance-period-bounds";

const PRESET_LABEL: Record<FinancePeriodPreset, string> = {
  DAY: "Dia",
  WEEK: "Semana",
  MONTH: "Mês",
  QUARTER: "Trimestre",
  SEMESTER: "Semestre",
  YEAR: "Ano",
};

const KIND_PT: Record<FinancialTransactionKind, string> = {
  INCOME: "Receita",
  EXPENSE: "Despesa",
};

type TxRow = {
  id: string;
  kind: FinancialTransactionKind;
  amountCents: number;
  occurredAt: Date;
  method: FinancialTransactionMethod;
  description: string | null;
};

type SimpleSummary = {
  incomeCents: number;
  expenseCents: number;
  netCents: number;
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

export function FinanceAnalyzePanel({
  reloadKey = 0,
  onPeriodBoundsChange,
}: {
  reloadKey?: number;
  onPeriodBoundsChange?: (start: Date, endInclusive: Date) => void;
}) {
  const [viewMode, setViewMode] = useState<"preset" | "custom">("preset");
  const [preset, setPreset] = useState<FinancePeriodPreset>("MONTH");
  const [offset, setOffset] = useState(0);
  const [customStartStr, setCustomStartStr] = useState(() => {
    const d = new Date();
    return toDateInputLocal(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [customEndStr, setCustomEndStr] = useState(() => toDateInputLocal(new Date()));

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);
  const [simpleSummary, setSimpleSummary] = useState<SimpleSummary | null>(null);
  const [txRows, setTxRows] = useState<TxRow[]>([]);
  const [periodLabel, setPeriodLabel] = useState("—");

  const notifyBounds = useCallback(
    (start: Date, endInclusive: Date) => {
      onPeriodBoundsChange?.(start, endInclusive);
    },
    [onPeriodBoundsChange],
  );

  const loadPreset = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getFinancePeriodReport({ preset, offset });
      if (!res.success || !res.data) {
        toast.error(res.success ? "Relatório indisponível." : res.error);
        return;
      }
      setReport(res.data);
      setSimpleSummary(null);
      setPeriodLabel(res.data.label);

      const start = new Date(res.data.startIso);
      const endInclusive = inclusiveEndFromExclusiveUtc(res.data.endIso);
      notifyBounds(start, endInclusive);

      const list = await listFinancialTransactions({ start, end: endInclusive });
      if (list.success && list.data) {
        setTxRows(list.data);
      }
    } finally {
      setLoading(false);
    }
  }, [notifyBounds, offset, preset]);

  const loadCustom = useCallback(async () => {
    const start = new Date(customStartStr + "T00:00:00");
    const end = new Date(customEndStr + "T23:59:59.999");
    if (start > end) {
      toast.error("Data de início deve ser anterior à data de fim.");
      return;
    }
    setLoading(true);
    try {
      setReport(null);
      const [sum, list] = await Promise.all([
        summarizeFinancialPeriod({ start, end }),
        listFinancialTransactions({ start, end }),
      ]);
      if (!sum.success || !sum.data) {
        toast.error(sum.success ? "Resumo indisponível." : sum.error);
      } else {
        setSimpleSummary(sum.data);
      }
      if (!list.success || !list.data) {
        toast.error(list.success ? "Lançamentos indisponíveis." : list.error);
        setTxRows([]);
      } else {
        setTxRows(list.data);
      }
      const label = `${start.toLocaleDateString("pt-BR")} – ${end.toLocaleDateString("pt-BR")}`;
      setPeriodLabel(label);
      notifyBounds(start, end);
    } finally {
      setLoading(false);
    }
  }, [customEndStr, customStartStr, notifyBounds]);

  useEffect(() => {
    if (viewMode === "preset") {
      void loadPreset();
    }
  }, [loadPreset, reloadKey, viewMode]);

  const totals = report?.totals;
  const maxBar = report
    ? Math.max(1, ...report.timeseries.map((t) => Math.max(t.incomeCents, t.expenseCents)))
    : 1;

  const displayIncome =
    totals?.grossIncomeCents ?? simpleSummary?.incomeCents ?? 0;
  const displayFixed = totals?.fixedExpenseCents ?? null;
  const displayVariable = totals?.variableExpenseCents ?? null;
  const displayExpenseTotal =
    displayFixed !== null && displayVariable !== null
      ? displayFixed + displayVariable
      : simpleSummary?.expenseCents ?? 0;
  const displayNet = totals?.netCents ?? simpleSummary?.netCents ?? 0;

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader>
          <CardTitle>Resumo financeiro</CardTitle>
          <CardDescription>
            Entrada bruta, despesas fixas e variáveis, e total líquido. O mesmo período é usado na
            exportação fiscal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {FINANCE_PERIOD_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setViewMode("preset");
                  setPreset(p);
                  setOffset(0);
                }}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm font-medium transition",
                  viewMode === "preset" && preset === p
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
                )}
              >
                {PRESET_LABEL[p]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setViewMode("custom")}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition",
                viewMode === "custom"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
              )}
            >
              Personalizado
            </button>
          </div>

          {viewMode === "preset" ? (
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
                <p className="text-sm font-semibold">{periodLabel}</p>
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
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="fin-start">Início</Label>
                <Input
                  id="fin-start"
                  type="date"
                  value={customStartStr}
                  onChange={(e) => setCustomStartStr(e.target.value)}
                  className="w-44"
                />
              </div>
              <div>
                <Label htmlFor="fin-end">Fim</Label>
                <Input
                  id="fin-end"
                  type="date"
                  value={customEndStr}
                  onChange={(e) => setCustomEndStr(e.target.value)}
                  className="w-44"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className={financeOutlineBtnClass}
                disabled={loading}
                onClick={() => void loadCustom()}
              >
                Aplicar intervalo
              </Button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/30">
              <p className="text-xs uppercase tracking-wide text-emerald-700/80 dark:text-emerald-400/80">
                Entrada bruta
              </p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {formatBrlFromCents(displayIncome)}
              </p>
              {report && <DeltaBadge pct={report.previous.grossDeltaPct} />}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-xs uppercase tracking-wide text-slate-500">Despesa fixa</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                {displayFixed !== null ? formatBrlFromCents(displayFixed) : "—"}
              </p>
              {viewMode === "custom" && (
                <p className="text-[10px] text-slate-400">Use presets para detalhar fixo/variável</p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-xs uppercase tracking-wide text-slate-500">Despesa variável</p>
              <p className="text-xl font-bold text-red-700 dark:text-red-400">
                {displayVariable !== null ? formatBrlFromCents(displayVariable) : "—"}
              </p>
            </div>
            <div
              className={cn(
                "rounded-xl border p-4",
                displayNet >= 0
                  ? "border-indigo-200 bg-indigo-50 dark:border-indigo-500/30 dark:bg-indigo-950/30"
                  : "border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-950/30",
              )}
            >
              <p className="text-xs uppercase tracking-wide text-slate-500">Total líquido</p>
              <p
                className={cn(
                  "text-xl font-bold",
                  displayNet >= 0
                    ? "text-indigo-700 dark:text-indigo-300"
                    : "text-orange-700 dark:text-orange-400",
                )}
              >
                {formatBrlFromCents(displayNet)}
              </p>
              {report && <DeltaBadge pct={report.previous.netDeltaPct} />}
              {viewMode === "custom" && simpleSummary && (
                <p className="text-[10px] text-slate-400">
                  Despesas totais: {formatBrlFromCents(displayExpenseTotal)}
                </p>
              )}
            </div>
          </div>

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

          {report && (report.byCategory.length > 0 || report.topPatients.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {report.byCategory.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                    Por categoria
                  </p>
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
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader>
          <CardTitle>Lançamentos do período</CardTitle>
          <CardDescription>
            Extrato detalhado de receitas e despesas em {periodLabel}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
            {txRows.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">Sem lançamentos neste período.</p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {txRows.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                    <Badge variant={t.kind === "INCOME" ? "default" : "secondary"}>
                      {KIND_PT[t.kind]}
                    </Badge>
                    <span className="font-medium">{formatBrlFromCents(t.amountCents)}</span>
                    <span className="text-slate-500">{METHOD_PT[t.method]}</span>
                    <span className="text-slate-400">
                      {new Date(t.occurredAt).toLocaleDateString("pt-BR")}
                    </span>
                    {t.description && (
                      <span className="w-full text-slate-600 dark:text-slate-400">{t.description}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
