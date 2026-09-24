"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { FinancialTransactionMethod } from "@prisma/client";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";
import { FinanceUnifiedIntake } from "./FinanceUnifiedIntake";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import { ServiceSpaceSelect } from "./ServiceSpaceSelect";
import { CardInstallmentOptions } from "./CardInstallmentOptions";
import type { CardInterestMode } from "@/lib/finance/card-installments";
import { rawMoneyToCents } from "./finance-format";

const METHOD_PT: Record<FinancialTransactionMethod, string> = {
  CASH: "Dinheiro",
  PIX: "PIX",
  CARD: "Cartão",
  TRANSFER: "Transferência",
  OTHER: "Outro",
};

type PatientPurchasesPayload = Array<{
  purchase: {
    id: string;
    serviceName: string;
    type: string;
    agreedPriceCents: number;
  };
  pendingCount: number;
  consumedCount: number;
  sessions: Array<{
    id: string;
    sequence: number;
    status: string;
    consumedAt: Date | null;
  }>;
}>;

export function FinanceRegisterPanel({
  busy,
  financePlan,
  financeRole = "ADMIN",
  canManagePatientServices = true,
  patients,
  services,
  activeServices,
  onEnvelope,
  onAgentChanged,
  onPatientCreated,
  purchasePatientId,
  purchaseServiceId,
  purchaseSpaceId,
  purchaseType,
  purchasePackageSessions,
  purchasePriceRaw,
  purchaseNotes,
  purchasePerformedDates,
  registerPayment,
  paymentMethod,
  purchaseInstallmentCount,
  purchaseInterestMode,
  purchaseInterestPercentRaw,
  txDateStr,
  onPurchasePatientId,
  onPurchaseServiceId,
  onPurchaseSpaceId,
  onPurchaseType,
  onPurchasePackageSessions,
  onPurchasePriceRaw,
  onPurchaseNotes,
  onPurchasePerformedDates,
  onRegisterPayment,
  onPaymentMethod,
  onPurchaseInstallmentCount,
  onPurchaseInterestMode,
  onPurchaseInterestPercentRaw,
  onTxDateStr,
  onPurchaseSubmit,
  txAmountRaw,
  txMethod,
  txDescription,
  txPatientId,
  txSpaceId,
  onTxAmountRaw,
  onTxMethod,
  onTxDescription,
  onTxPatientId,
  onTxSpaceId,
  onTxSubmit,
  purchaseHistory,
  sessionMarkDraft,
  onSessionMarkDraftChange,
  onConfirmSessionMarkDraft,
  onConsumeSession,
  formatBrl,
}: {
  busy: boolean;
  financePlan: {
    maxAudioMinutes: number;
    officeFinanceAllowsImageUpload: boolean;
    canUseFinanceAssistant: boolean;
  } | null;
  /** MEMBER: só entradas (sem venda/despesa na UI). */
  financeRole?: "ADMIN" | "MEMBER";
  /** MEMBER com flag; ADMIN sempre true. */
  canManagePatientServices?: boolean;
  patients: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string; defaultPriceCents: number; active: boolean }>;
  activeServices: Array<{ id: string; name: string; defaultPriceCents: number }>;
  onEnvelope: (env: OfficeFinanceExtractionEnvelope) => void;
  onAgentChanged: () => void;
  onPatientCreated: () => void;
  purchasePatientId: string;
  purchaseServiceId: string;
  purchaseSpaceId: string;
  purchaseType: "SINGLE" | "PACKAGE";
  purchasePackageSessions: string;
  purchasePriceRaw: string;
  purchaseNotes: string;
  purchasePerformedDates: string[];
  registerPayment: boolean;
  paymentMethod: FinancialTransactionMethod;
  purchaseInstallmentCount: string;
  purchaseInterestMode: CardInterestMode;
  purchaseInterestPercentRaw: string;
  txDateStr: string;
  onPurchasePatientId: (v: string) => void;
  onPurchaseServiceId: (v: string) => void;
  onPurchaseSpaceId: (v: string) => void;
  onPurchaseType: (v: "SINGLE" | "PACKAGE") => void;
  onPurchasePackageSessions: (v: string) => void;
  onPurchasePriceRaw: (v: string) => void;
  onPurchaseNotes: (v: string) => void;
  onPurchasePerformedDates: (v: string[]) => void;
  onRegisterPayment: (v: boolean) => void;
  onPaymentMethod: (v: FinancialTransactionMethod) => void;
  onPurchaseInstallmentCount: (v: string) => void;
  onPurchaseInterestMode: (v: CardInterestMode) => void;
  onPurchaseInterestPercentRaw: (v: string) => void;
  onTxDateStr: (v: string) => void;
  onPurchaseSubmit: (e: React.FormEvent) => void;
  txAmountRaw: string;
  txMethod: FinancialTransactionMethod;
  txDescription: string;
  txPatientId: string;
  txSpaceId: string;
  onTxAmountRaw: (v: string) => void;
  onTxMethod: (v: FinancialTransactionMethod) => void;
  onTxDescription: (v: string) => void;
  onTxPatientId: (v: string) => void;
  onTxSpaceId: (v: string) => void;
  onTxSubmit: (e: React.FormEvent) => void;
  purchaseHistory: PatientPurchasesPayload | null;
  sessionMarkDraft: {
    patientId: string;
    purchaseId: string;
    dates: string[];
    summary: string | null;
    needsPurchasePick: boolean;
  } | null;
  onSessionMarkDraftChange: (
    next: {
      patientId: string;
      purchaseId: string;
      dates: string[];
      summary: string | null;
      needsPurchasePick: boolean;
    } | null,
  ) => void;
  onConfirmSessionMarkDraft: () => void;
  onConsumeSession: (sessionId: string) => void;
  formatBrl: (cents: number) => string;
}) {
  const isMember = financeRole === "MEMBER";

  return (
    <div className="space-y-6">
      {financePlan && (
        <FinanceUnifiedIntake
          allowImageUpload={financePlan.officeFinanceAllowsImageUpload}
          maxAudioMinutes={financePlan.maxAudioMinutes}
          canUseFinanceAssistant={financePlan.canUseFinanceAssistant}
          disabled={busy}
          patients={patients}
          services={services}
          financeRole={financeRole}
          onEnvelope={onEnvelope}
          onAgentChanged={onAgentChanged}
          onPatientCreated={onPatientCreated}
        />
      )}

      <div className={`grid gap-6 ${isMember ? "" : ""}`}>
        {!isMember && (
        <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
          <CardHeader>
            <CardTitle>Venda ao paciente</CardTitle>
            <CardDescription>
              Toda receita de serviço/pacote fica vinculada a um paciente — selecione no menu ou
              mencione no áudio do assistente. Não é necessário abrir evolução para registrar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onPurchaseSubmit} className="space-y-3">
              <ServiceSpaceSelect
                id="pp-space"
                value={purchaseSpaceId}
                onChange={onPurchaseSpaceId}
                label="Espaço desta venda"
                disabled={busy}
              />
              <div>
                <Label htmlFor="pp-patient">Paciente</Label>
                <select
                  id="pp-patient"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm shadow-sm dark:border-border dark:bg-card"
                  value={purchasePatientId}
                  onChange={(e) => onPurchasePatientId(e.target.value)}
                  required
                >
                  <option value="">Selecione o paciente</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="pp-svc">Serviço</Label>
                <select
                  id="pp-svc"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm shadow-sm dark:border-border dark:bg-card"
                  value={purchaseServiceId}
                  onChange={(e) => onPurchaseServiceId(e.target.value)}
                >
                  {activeServices.length === 0 ? (
                    <option value="">Cadastre um serviço ativo no Catálogo</option>
                  ) : (
                    activeServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="purchaseType"
                    checked={purchaseType === "SINGLE"}
                    onChange={() => onPurchaseType("SINGLE")}
                  />
                  Consulta única
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="purchaseType"
                    checked={purchaseType === "PACKAGE"}
                    onChange={() => onPurchaseType("PACKAGE")}
                  />
                  Pacote
                </label>
              </div>
              {purchaseType === "PACKAGE" && (
                <div>
                  <Label htmlFor="pkg-n">Número de sessões</Label>
                  <Input
                    id="pkg-n"
                    type="number"
                    min={2}
                    value={purchasePackageSessions}
                    onChange={(e) => onPurchasePackageSessions(e.target.value)}
                  />
                </div>
              )}
              <div>
                <Label htmlFor="pp-price">Valor combinado (R$)</Label>
                <Input
                  id="pp-price"
                  inputMode="decimal"
                  value={purchasePriceRaw}
                  onChange={(e) => onPurchasePriceRaw(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="pp-notes">Notas internas</Label>
                <Textarea
                  id="pp-notes"
                  value={purchaseNotes}
                  onChange={(e) => onPurchaseNotes(e.target.value)}
                  rows={2}
                />
              </div>
              {purchaseType === "PACKAGE" ? (
                <div className="rounded-md border border-border bg-muted/30 p-3 text-sm space-y-2">
                  <p className="font-medium">Sessões já realizadas (áudio ou manual)</p>
                  {purchasePerformedDates.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                      {purchasePerformedDates.map((ymd) => {
                        const [y, m, d] = ymd.split("-");
                        const label = y && m && d ? `${d}/${m}/${y}` : ymd;
                        return (
                          <li key={ymd} className="flex flex-wrap items-center gap-2">
                            <span>{label}</span>
                            <button
                              type="button"
                              className="text-xs text-destructive underline"
                              onClick={() =>
                                onPurchasePerformedDates(
                                  purchasePerformedDates.filter((x) => x !== ymd),
                                )
                              }
                            >
                              Remover
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Nenhuma — todas nascem pendentes.
                    </p>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Label htmlFor="pp-performed-add">Data</Label>
                      <Input
                        id="pp-performed-add"
                        type="date"
                        max={txDateStr}
                        onChange={(e) => {
                          const ymd = e.target.value;
                          if (!ymd || purchasePerformedDates.includes(ymd)) return;
                          onPurchasePerformedDates(
                            [...purchasePerformedDates, ymd].sort(),
                          );
                          e.target.value = "";
                        }}
                      />
                    </div>
                    {purchasePerformedDates.length > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onPurchasePerformedDates([])}
                      >
                        Limpar
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={registerPayment}
                  onChange={(e) => onRegisterPayment(e.target.checked)}
                />
                Registrar receita no caixa nesta data
              </label>
              {registerPayment && (
                <>
                  <div>
                    <Label htmlFor="pay-m">Forma de pagamento</Label>
                    <select
                      id="pay-m"
                      className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                      value={paymentMethod}
                      onChange={(e) => {
                        const next = e.target.value as FinancialTransactionMethod;
                        onPaymentMethod(next);
                        if (next !== "CARD") {
                          onPurchaseInstallmentCount("");
                          onPurchaseInterestMode("none");
                          onPurchaseInterestPercentRaw("");
                        }
                      }}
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
                  {paymentMethod === "CARD" ? (
                    <CardInstallmentOptions
                      idPrefix="register-purchase"
                      installmentCount={purchaseInstallmentCount}
                      onInstallmentCountChange={onPurchaseInstallmentCount}
                      interestMode={purchaseInterestMode}
                      onInterestModeChange={onPurchaseInterestMode}
                      interestPercentRaw={purchaseInterestPercentRaw}
                      onInterestPercentRawChange={onPurchaseInterestPercentRaw}
                      baseAmountCents={rawMoneyToCents(purchasePriceRaw)}
                    />
                  ) : null}
                  <div>
                    <Label htmlFor="pay-d">Data do recebimento</Label>
                    <Input
                      id="pay-d"
                      type="date"
                      value={txDateStr}
                      onChange={(e) => onTxDateStr(e.target.value)}
                    />
                  </div>
                </>
              )}
              <Button type="submit" className="w-full" disabled={busy || activeServices.length === 0}>
                Registrar venda / pacote
              </Button>
            </form>
          </CardContent>
        </Card>
        )}

        {isMember ? (
        <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
          <CardHeader>
            <CardTitle>Registrar entrada</CardTitle>
            <CardDescription>
              Receitas sempre vinculadas a um paciente do seu escopo (selecione no menu).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onTxSubmit} className="space-y-3">
              <ServiceSpaceSelect
                id="tx-space"
                value={txSpaceId}
                onChange={onTxSpaceId}
                label="Espaço deste lançamento"
                disabled={busy}
              />
              <div>
                <Label htmlFor="tv-patient">Paciente</Label>
                <select
                  id="tv-patient"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={txPatientId}
                  onChange={(e) => onTxPatientId(e.target.value)}
                  required
                >
                  <option value="">Selecione o paciente</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="tv-val">Valor (R$)</Label>
                <Input
                  id="tv-val"
                  inputMode="decimal"
                  value={txAmountRaw}
                  onChange={(e) => onTxAmountRaw(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="tv-d">Data</Label>
                <Input
                  id="tv-d"
                  type="date"
                  value={txDateStr}
                  onChange={(e) => onTxDateStr(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="tv-m">Forma</Label>
                <select
                  id="tv-m"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={txMethod}
                  onChange={(e) => onTxMethod(e.target.value as FinancialTransactionMethod)}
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
              <div>
                <Label htmlFor="tv-desc">Descrição</Label>
                <Textarea
                  id="tv-desc"
                  value={txDescription}
                  onChange={(e) => onTxDescription(e.target.value)}
                  rows={2}
                />
              </div>
              <Button type="submit" variant="outline" className={financeOutlineBtnClass} disabled={busy}>
                Registrar entrada
              </Button>
            </form>
          </CardContent>
        </Card>
        ) : null}
      </div>

      <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
        <CardHeader>
          <CardTitle>Sessões do paciente</CardTitle>
          <CardDescription>
            Pacotes de sessões são consumidos automaticamente na agenda e evolução; ajuste manualmente
            aqui se necessário.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {canManagePatientServices && sessionMarkDraft ? (
            <div className="mb-6 rounded-lg border border-clinical/40 bg-clinical/5 p-4 text-sm">
              <p className="font-medium text-foreground">Atualizar sessões de plano existente</p>
              <p className="mt-1 text-muted-foreground">
                O áudio pediu para marcar sessões já realizadas — nada será salvo sem a sua
                confirmação.
              </p>
              {sessionMarkDraft.summary ? (
                <p className="mt-2 text-xs text-muted-foreground">{sessionMarkDraft.summary}</p>
              ) : null}
              <div className="mt-3 space-y-2">
                <Label htmlFor="session-mark-purchase">Plano / pacote</Label>
                <select
                  id="session-mark-purchase"
                  className="flex h-10 w-full max-w-lg rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={sessionMarkDraft.purchaseId}
                  onChange={(e) =>
                    onSessionMarkDraftChange({
                      ...sessionMarkDraft,
                      purchaseId: e.target.value,
                      needsPurchasePick: false,
                    })
                  }
                  disabled={busy}
                >
                  {sessionMarkDraft.needsPurchasePick || !sessionMarkDraft.purchaseId ? (
                    <option value="">Selecione o plano</option>
                  ) : null}
                  {(purchaseHistory ?? [])
                    .filter((row) => row.pendingCount > 0)
                    .map((row) => (
                      <option key={row.purchase.id} value={row.purchase.id}>
                        {row.purchase.serviceName} · {row.pendingCount} pendente(s)
                      </option>
                    ))}
                </select>
              </div>
              <ul className="mt-3 space-y-2 text-muted-foreground">
                {sessionMarkDraft.dates.map((ymd) => {
                  const [y, m, d] = ymd.split("-");
                  const label = y && m && d ? `${d}/${m}/${y}` : ymd;
                  return (
                    <li key={ymd} className="flex flex-wrap items-center gap-2">
                      <span>{label}</span>
                      <button
                        type="button"
                        className="text-xs text-destructive underline"
                        disabled={busy}
                        onClick={() =>
                          onSessionMarkDraftChange({
                            ...sessionMarkDraft,
                            dates: sessionMarkDraft.dates.filter((x) => x !== ymd),
                          })
                        }
                      >
                        Remover
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={
                    busy ||
                    !sessionMarkDraft.purchaseId ||
                    sessionMarkDraft.dates.length === 0
                  }
                  onClick={onConfirmSessionMarkDraft}
                >
                  Confirmar sessões realizadas
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => onSessionMarkDraftChange(null)}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : null}

          <div className="mb-4">
            <Label htmlFor="ph-patient">Paciente</Label>
            <select
              id="ph-patient"
              className="mt-1 flex h-10 max-w-lg rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
              value={purchasePatientId}
              onChange={(e) => onPurchasePatientId(e.target.value)}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          {!purchaseHistory || purchaseHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Este paciente ainda não tem compras registradas.</p>
          ) : (
            <ul className="space-y-4">
              {purchaseHistory.map((row) => (
                <li
                  key={row.purchase.id}
                  className="rounded-xl border border-border p-4 dark:border-border"
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="font-semibold">{row.purchase.serviceName}</p>
                    <Badge variant="outline">
                      {row.purchase.type === "SINGLE" ? "Única" : "Pacote"}
                    </Badge>
                    <span className="text-sm text-muted-foreground">
                      {formatBrl(row.purchase.agreedPriceCents)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.pendingCount} pendente(s) · {row.consumedCount} realizada(s) · total{" "}
                    {row.sessions.length}
                  </p>
                  <ul className="mt-3 space-y-2">
                    {row.sessions.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 dark:bg-muted/70"
                      >
                        <span>
                          #{s.sequence} · {s.status}
                          {s.consumedAt && (
                            <span className="ml-2 text-xs text-muted-foreground">
                              {new Date(s.consumedAt).toLocaleString("pt-BR")}
                            </span>
                          )}
                        </span>
                        {s.status === "PENDING" && canManagePatientServices && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => onConsumeSession(s.id)}
                          >
                            Marcar realizada
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
