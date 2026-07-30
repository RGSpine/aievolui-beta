"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Loader2, TrendingDown, TrendingUp, Undo2 } from "lucide-react";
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
  listPendingPaymentPurchases,
  summarizeFinancialPeriod,
  voidFinancialTransaction,
  updateFinancialTransactionMeta,
} from "@/app/actions/clinic-finances";
import type { FinancePeriodReport as ReportData } from "@/app/actions/clinic-finances";
import { FINANCE_PERIOD_PRESETS, type FinancePeriodPreset } from "@/lib/finance/period";
import type { FinancialTransactionKind, FinancialTransactionMethod } from "@prisma/client";
import { formatBrlFromCents, METHOD_PT } from "./finance-format";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import { inclusiveEndFromExclusiveUtc, toDateInputLocal } from "./finance-period-bounds";
import { FinanceSpaceSwitcher, type SpaceViewValue } from "./FinanceSpaceSwitcher";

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
  category: string | null;
  canVoid: boolean;
};

type PendingRow = {
  purchaseId: string;
  patientId: string;
  patientName: string;
  serviceName: string;
  agreedPriceCents: number;
  purchasedAt: Date;
  collectHref: string;
};

type SimpleSummary = {
  incomeCents: number;
  expenseCents: number;
  netCents: number;
};

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) {
    return <span className="text-xs text-muted-foreground">— sem base anterior</span>;
  }
  const up = pct >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        up ? "text-clinical" : "text-destructive dark:text-destructive",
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
  initialPreset,
  initialAnchorIso,
  initialFrom,
  initialTo,
  highlightPending = false,
}: {
  reloadKey?: number;
  onPeriodBoundsChange?: (start: Date, endInclusive: Date) => void;
  initialPreset?: FinancePeriodPreset | null;
  initialAnchorIso?: string | null;
  initialFrom?: string | null;
  initialTo?: string | null;
  highlightPending?: boolean;
}) {
  const [spaceView, setSpaceView] = useState<SpaceViewValue>("all");
  const [viewMode, setViewMode] = useState<"preset" | "custom">(
    initialFrom && initialTo ? "custom" : "preset",
  );
  const [preset, setPreset] = useState<FinancePeriodPreset>(initialPreset ?? "MONTH");
  const [offset, setOffset] = useState(0);
  const [anchorIso] = useState<string | null>(initialAnchorIso ?? null);
  const [customStartStr, setCustomStartStr] = useState(() => {
    if (initialFrom) return initialFrom;
    const d = new Date();
    return toDateInputLocal(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [customEndStr, setCustomEndStr] = useState(() =>
    initialTo ? initialTo : toDateInputLocal(new Date()),
  );

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);
  const [simpleSummary, setSimpleSummary] = useState<SimpleSummary | null>(null);
  const [txRows, setTxRows] = useState<TxRow[]>([]);
  const [pendingRows, setPendingRows] = useState<PendingRow[]>([]);
  const [periodLabel, setPeriodLabel] = useState("—");
  const [voidingId, setVoidingId] = useState<string | null>(null);

  const notifyBounds = useCallback(
    (start: Date, endInclusive: Date) => {
      onPeriodBoundsChange?.(start, endInclusive);
    },
    [onPeriodBoundsChange],
  );

  const loadPreset = useCallback(async () => {
    setLoading(true);
    try {
      const spaceParam = spaceView === "all" ? undefined : spaceView;
      const res = await getFinancePeriodReport({
        preset,
        offset,
        ...(anchorIso && offset === 0 ? { anchorIso } : {}),
        ...(spaceParam ? { serviceSpaceId: spaceParam } : {}),
      });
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

      const [list, pending] = await Promise.all([
        listFinancialTransactions({
          start,
          end: endInclusive,
          ...(spaceParam ? { serviceSpaceId: spaceParam } : {}),
        }),
        listPendingPaymentPurchases({
          limit: 12,
          ...(spaceParam ? { serviceSpaceId: spaceParam } : {}),
        }),
      ]);
      if (list.success && list.data) {
        setTxRows(list.data);
      }
      if (pending.success && pending.data) {
        setPendingRows(pending.data);
      }
    } finally {
      setLoading(false);
    }
  }, [anchorIso, notifyBounds, offset, preset, spaceView]);

  const loadCustom = useCallback(async () => {
    const start = new Date(customStartStr + "T00:00:00");
    const end = new Date(customEndStr + "T23:59:59.999");
    if (start > end) {
      toast.error("Data de início deve ser anterior à data de fim.");
      return;
    }
    setLoading(true);
    try {
      const spaceParam = spaceView === "all" ? undefined : spaceView;
      const spaceFilter = spaceParam ? { serviceSpaceId: spaceParam } : {};
      setReport(null);
      const [sum, list, pending] = await Promise.all([
        summarizeFinancialPeriod({ start, end, ...spaceFilter }),
        listFinancialTransactions({
          start,
          end,
          ...spaceFilter,
        }),
        listPendingPaymentPurchases({
          limit: 12,
          ...spaceFilter,
        }),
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
      if (pending.success && pending.data) {
        setPendingRows(pending.data);
      }
      const label = `${start.toLocaleDateString("pt-BR")} – ${end.toLocaleDateString("pt-BR")}`;
      setPeriodLabel(label);
      notifyBounds(start, end);
    } finally {
      setLoading(false);
    }
  }, [customEndStr, customStartStr, notifyBounds, spaceView]);

  useEffect(() => {
    if (viewMode === "preset") {
      void loadPreset();
    } else if (initialFrom && initialTo) {
      void loadCustom();
    }
  }, [loadPreset, loadCustom, reloadKey, viewMode, initialFrom, initialTo]);

  async function handleVoid(id: string) {
    const reason = window.prompt("Motivo do estorno (obrigatório):");
    if (!reason || reason.trim().length < 3) {
      toast.error("Informe um motivo com pelo menos 3 caracteres.");
      return;
    }
    if (!window.confirm("Estornar este lançamento? Ele sai do relatório e do extrato.")) return;
    setVoidingId(id);
    try {
      const res = await voidFinancialTransaction({ transactionId: id, reason: reason.trim() });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Lançamento estornado.");
      if (viewMode === "preset") await loadPreset();
      else await loadCustom();
    } finally {
      setVoidingId(null);
    }
  }

  async function handleQuickEditDescription(id: string, current: string | null) {
    const next = window.prompt("Nova descrição:", current ?? "");
    if (next === null) return;
    const res = await updateFinancialTransactionMeta({
      transactionId: id,
      description: next.trim(),
    });
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    toast.success("Descrição atualizada.");
    if (viewMode === "preset") await loadPreset();
    else await loadCustom();
  }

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
      <FinanceSpaceSwitcher onChange={setSpaceView} />

      {(highlightPending || pendingRows.length > 0) && (
        <Card
          className={cn(
            "border-warning/40 bg-warning/10 shadow-sm dark:border-warning/30 dark:bg-warning/15",
            highlightPending && "ring-2 ring-warning/40",
          )}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Pagamentos pendentes</CardTitle>
            <CardDescription>
              Vendas sem entrada no caixa. Cobrar reabre o fluxo na ficha / registrar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pendingRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma compra pendente.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {pendingRows.map((p) => (
                  <li
                    key={p.purchaseId}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2"
                  >
                    <span className="font-medium">{p.patientName}</span>
                    <span className="text-muted-foreground">{p.serviceName}</span>
                    <span className="font-medium">{formatBrlFromCents(p.agreedPriceCents)}</span>
                    <Link
                      href={p.collectHref}
                      className="ml-auto text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Registrar pagamento
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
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
                    ? "bg-clinical shadow-sm"
                    : "bg-muted text-foreground/90 hover:bg-muted dark:bg-muted dark:text-muted-foreground dark:hover:bg-muted",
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
                  ? "bg-clinical shadow-sm"
                  : "bg-muted text-foreground/90 hover:bg-muted dark:bg-muted dark:text-muted-foreground dark:hover:bg-muted",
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
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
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
            <div className="rounded-xl border border-clinical/30 bg-clinical/10 p-4 dark:border-clinical/30 dark:bg-clinical/15">
              <p className="text-xs uppercase tracking-wide text-clinical/80 dark:text-clinical/80">
                Entrada bruta
              </p>
              <p className="text-xl font-bold text-clinical dark:text-clinical">
                {formatBrlFromCents(displayIncome)}
              </p>
              {report && <DeltaBadge pct={report.previous.grossDeltaPct} />}
            </div>
            <div className="rounded-xl border border-border bg-muted p-4 dark:border-border dark:bg-muted/40">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Despesa fixa</p>
              <p className="text-xl font-bold text-warning">
                {displayFixed !== null ? formatBrlFromCents(displayFixed) : "—"}
              </p>
              {viewMode === "custom" && (
                <p className="text-[10px] text-muted-foreground">Use presets para detalhar fixo/variável</p>
              )}
            </div>
            <div className="rounded-xl border border-border bg-muted p-4 dark:border-border dark:bg-muted/40">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Despesa variável</p>
              <p className="text-xl font-bold text-destructive">
                {displayVariable !== null ? formatBrlFromCents(displayVariable) : "—"}
              </p>
            </div>
            <div
              className={cn(
                "rounded-xl border p-4",
                displayNet >= 0
                  ? "border-clinical/30 bg-clinical/10 dark:border-clinical/30 dark:bg-clinical/15"
                  : "border-warning/30 bg-warning/10 dark:border-warning/40 dark:bg-warning/15",
              )}
            >
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total líquido</p>
              <p
                className={cn(
                  "text-xl font-bold",
                  displayNet >= 0
                    ? "text-clinical"
                    : "text-warning",
                )}
              >
                {formatBrlFromCents(displayNet)}
              </p>
              {report && <DeltaBadge pct={report.previous.netDeltaPct} />}
              {viewMode === "custom" && simpleSummary && (
                <p className="text-[10px] text-muted-foreground">
                  Despesas totais: {formatBrlFromCents(displayExpenseTotal)}
                </p>
              )}
            </div>
          </div>

          {report && report.timeseries.length > 0 && (
            <div className="rounded-xl border border-border p-4 dark:border-border">
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Evolução no período (verde = receita · vermelho = despesa)
              </p>
              <div className="flex items-end gap-1 overflow-x-auto pb-2" style={{ minHeight: 88 }}>
                {report.timeseries.map((t) => (
                  <div key={t.key} className="flex min-w-[18px] flex-1 flex-col items-center gap-1">
                    <div className="flex h-16 items-end gap-0.5">
                      <div
                        className="w-2 rounded-t bg-clinical"
                        style={{ height: `${Math.round((t.incomeCents / maxBar) * 100)}%` }}
                        title={`Receita: ${formatBrlFromCents(t.incomeCents)}`}
                      />
                      <div
                        className="w-2 rounded-t bg-destructive"
                        style={{ height: `${Math.round((t.expenseCents / maxBar) * 100)}%` }}
                        title={`Despesa: ${formatBrlFromCents(t.expenseCents)}`}
                      />
                    </div>
                    <span className="whitespace-nowrap text-[10px] text-muted-foreground">{t.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report && (report.byCategory.length > 0 || report.topPatients.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {report.byCategory.length > 0 && (
                <div className="rounded-xl border border-border p-4 dark:border-border">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Por categoria
                  </p>
                  <ul className="space-y-1 text-sm">
                    {report.byCategory.slice(0, 6).map((c) => (
                      <li key={c.category} className="flex items-center justify-between gap-2">
                        <span className="truncate text-foreground/90">{c.category}</span>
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
                <div className="rounded-xl border border-border p-4 dark:border-border">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Pacientes que mais geraram receita
                  </p>
                  <ul className="space-y-1 text-sm">
                    {report.topPatients.map((p) => (
                      <li key={p.patientId} className="flex items-center justify-between gap-2">
                        <span className="truncate text-foreground/90">{p.name}</span>
                        <span className="font-medium text-clinical dark:text-clinical">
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

      <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
        <CardHeader>
          <CardTitle>Lançamentos do período</CardTitle>
          <CardDescription>
            Extrato detalhado de receitas e despesas em {periodLabel}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-h-80 overflow-y-auto rounded-xl border border-border">
            {txRows.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Sem lançamentos neste período.</p>
            ) : (
              <ul className="divide-y divide-border dark:divide-border">
                {txRows.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                    <Badge variant={t.kind === "INCOME" ? "default" : "secondary"}>
                      {KIND_PT[t.kind]}
                    </Badge>
                    <span className="font-medium">{formatBrlFromCents(t.amountCents)}</span>
                    <span className="text-muted-foreground">{METHOD_PT[t.method]}</span>
                    <span className="text-muted-foreground">
                      {new Date(t.occurredAt).toLocaleDateString("pt-BR")}
                    </span>
                    {t.description && (
                      <button
                        type="button"
                        className="w-full text-left text-muted-foreground hover:underline"
                        onClick={() => void handleQuickEditDescription(t.id, t.description)}
                        title="Editar descrição"
                      >
                        {t.description}
                      </button>
                    )}
                    {!t.description && (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground hover:underline"
                        onClick={() => void handleQuickEditDescription(t.id, null)}
                      >
                        + descrição
                      </button>
                    )}
                    {t.canVoid && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="ml-auto h-7 gap-1 px-2 text-destructive"
                        disabled={voidingId === t.id}
                        onClick={() => void handleVoid(t.id)}
                      >
                        {voidingId === t.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Undo2 className="h-3 w-3" />
                        )}
                        Estornar
                      </Button>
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
