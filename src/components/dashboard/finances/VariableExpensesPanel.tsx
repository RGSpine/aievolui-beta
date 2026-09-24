"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FinancialTransactionMethod } from "@prisma/client";
import { createFinancialTransaction } from "@/app/actions/clinic-finances";
import { FinanceFormIntakeToolbar } from "@/components/dashboard/finances/FinanceFormIntakeToolbar";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";
import { yyyyMmDdToSaoPauloNoon } from "@/lib/finance/portuguese-payment";
import { formatBrlFromCents, rawMoneyToCents, todayInput, METHOD_PT } from "./finance-format";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import { ServiceSpaceSelect } from "./ServiceSpaceSelect";

/**
 * Gastos variáveis / imprevistos do mês (conserto, aparelho, material…).
 * Lança EXPENSE VARIABLE no caixa — entra no líquido da aba Analisar.
 */
export function VariableExpensesPanel({
  onChanged,
  allowImageUpload = false,
  maxAudioMinutes = 120,
  outlineBtnClass,
}: {
  onChanged?: () => void;
  allowImageUpload?: boolean;
  maxAudioMinutes?: number;
  outlineBtnClass?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [description, setDescription] = useState("");
  const [amountRaw, setAmountRaw] = useState("");
  const [category, setCategory] = useState("");
  const [method, setMethod] = useState<FinancialTransactionMethod>("PIX");
  const [dateStr, setDateStr] = useState(todayInput());
  const [spaceId, setSpaceId] = useState("");
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  function resetForm() {
    setDescription("");
    setAmountRaw("");
    setCategory("");
    setMethod("PIX");
    setDateStr(todayInput());
    setSpaceId("");
  }

  function applyEnvelope(env: OfficeFinanceExtractionEnvelope) {
    env.warnings.forEach((msg) => toast.warning(msg, { duration: 7000 }));
    const kind = env.model.transactionKindGuess;
    if (
      env.model.recordType !== "standalone_transaction" &&
      kind !== "EXPENSE" &&
      env.suggestedStandaloneAmountCents == null
    ) {
      toast.info("Descreva um gasto pontual (ex.: conserto, material, aparelho).");
      return;
    }
    if (kind === "INCOME") {
      toast.info("Isso parece uma entrada. Use Registrar para receitas.");
      return;
    }
    const amount =
      env.suggestedStandaloneAmountCents ??
      (env.model.agreedAmountReais != null
        ? Math.round(env.model.agreedAmountReais * 100)
        : null);
    if (amount != null && amount > 0) {
      setAmountRaw((amount / 100).toFixed(2).replace(".", ","));
    }
    const desc =
      env.model.narrativeSummaryPt?.trim() ||
      env.model.recurringNameGuess?.trim() ||
      env.suggestedPaymentNote ||
      "";
    if (desc) setDescription(desc);
    if (env.model.categoryGuess) setCategory(env.model.categoryGuess);
    if (env.model.paymentMethodGuess) setMethod(env.model.paymentMethodGuess);
    if (env.suggestedOccurredYyyyMmDd) setDateStr(env.suggestedOccurredYyyyMmDd);
    toast.success("Gasto variável sugerido — confira antes de salvar.");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cents = rawMoneyToCents(amountRaw);
    if (cents == null || cents <= 0) {
      toast.error("Informe um valor válido.");
      return;
    }
    if (!description.trim()) {
      toast.error("Descreva o gasto (ex.: conserto do ar-condicionado).");
      return;
    }
    const occurredAt =
      yyyyMmDdToSaoPauloNoon(dateStr) ?? new Date(`${dateStr}T12:00:00-03:00`);

    setBusy(true);
    try {
      const res = await createFinancialTransaction({
        kind: "EXPENSE",
        amountCents: cents,
        occurredAt,
        method,
        description: description.trim(),
        category: category.trim() || "imprevisto",
        expenseNature: "VARIABLE",
        source: "MANUAL",
        ...(spaceId.trim() ? { serviceSpaceId: spaceId.trim() } : {}),
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setLastSaved(
        `${description.trim()} · ${formatBrlFromCents(cents)} em ${occurredAt.toLocaleDateString("pt-BR")}`,
      );
      toast.success("Gasto variável lançado no caixa — já entra no líquido em Analisar.");
      resetForm();
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
      <CardHeader>
        <CardTitle>Gastos variáveis / imprevistos</CardTitle>
        <CardDescription>
          Saídas pontuais do mês — conserto, aparelho novo, material, taxa avulsa. Não se
          repetem automaticamente; entram no total líquido da aba Analisar.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <FinanceFormIntakeToolbar
          target="standalone"
          allowImageUpload={allowImageUpload}
          maxAudioMinutes={maxAudioMinutes}
          disabled={busy}
          outlineBtnClass={outlineBtnClass ?? financeOutlineBtnClass}
          hint="Descreva o imprevisto em áudio/texto ou anexe o comprovante."
          onEnvelope={applyEnvelope}
        />
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <ServiceSpaceSelect
            id="var-space"
            value={spaceId}
            onChange={setSpaceId}
            label="Espaço deste gasto"
            disabled={busy}
          />
          <div>
            <Label htmlFor="var-desc">O que foi</Label>
            <Textarea
              id="var-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: conserto do ar-condicionado / compra de ultrassom"
              disabled={busy}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="var-amount">Valor (R$)</Label>
              <Input
                id="var-amount"
                inputMode="decimal"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                placeholder="350,00"
                disabled={busy}
              />
            </div>
            <div>
              <Label htmlFor="var-date">Data</Label>
              <Input
                id="var-date"
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="var-cat">Categoria</Label>
              <Input
                id="var-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="imprevisto, equipamento, manutenção…"
                disabled={busy}
              />
            </div>
            <div>
              <Label htmlFor="var-method">Forma de pagamento</Label>
              <select
                id="var-method"
                className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                value={method}
                onChange={(e) => setMethod(e.target.value as FinancialTransactionMethod)}
                disabled={busy}
              >
                {(Object.entries(METHOD_PT) as Array<[FinancialTransactionMethod, string]>).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? "Salvando…" : "Lançar gasto variável"}
          </Button>
          {lastSaved ? (
            <p className="text-xs text-muted-foreground">Último lançamento: {lastSaved}</p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
