"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { FinancialTransactionKind, FinancialTransactionMethod } from "@prisma/client";
import type { OfficeFinanceExtractTarget } from "@/lib/office-finance-extract-target";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";
import { FinanceUnifiedIntake } from "./FinanceUnifiedIntake";
import { financeOutlineBtnClass } from "./finance-outline-btn";

const METHOD_PT: Record<FinancialTransactionMethod, string> = {
  CASH: "Dinheiro",
  PIX: "PIX",
  CARD: "Cartão",
  TRANSFER: "Transferência",
  OTHER: "Outro",
};

const KIND_PT: Record<FinancialTransactionKind, string> = {
  INCOME: "Receita",
  EXPENSE: "Despesa",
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
  intakeIntent,
  onIntakeIntentChange,
  patients,
  services,
  activeServices,
  onEnvelope,
  onAgentChanged,
  onPatientCreated,
  purchasePatientId,
  purchaseServiceId,
  purchaseType,
  purchasePackageSessions,
  purchasePriceRaw,
  purchaseNotes,
  registerPayment,
  paymentMethod,
  txDateStr,
  onPurchasePatientId,
  onPurchaseServiceId,
  onPurchaseType,
  onPurchasePackageSessions,
  onPurchasePriceRaw,
  onPurchaseNotes,
  onRegisterPayment,
  onPaymentMethod,
  onTxDateStr,
  onPurchaseSubmit,
  txKind,
  txAmountRaw,
  txMethod,
  txDescription,
  txPatientId,
  onTxKind,
  onTxAmountRaw,
  onTxMethod,
  onTxDescription,
  onTxPatientId,
  onTxSubmit,
  purchaseHistory,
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
  intakeIntent: OfficeFinanceExtractTarget;
  onIntakeIntentChange: (v: OfficeFinanceExtractTarget) => void;
  patients: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string; defaultPriceCents: number; active: boolean }>;
  activeServices: Array<{ id: string; name: string; defaultPriceCents: number }>;
  onEnvelope: (env: OfficeFinanceExtractionEnvelope) => void;
  onAgentChanged: () => void;
  onPatientCreated: () => void;
  purchasePatientId: string;
  purchaseServiceId: string;
  purchaseType: "SINGLE" | "PACKAGE";
  purchasePackageSessions: string;
  purchasePriceRaw: string;
  purchaseNotes: string;
  registerPayment: boolean;
  paymentMethod: FinancialTransactionMethod;
  txDateStr: string;
  onPurchasePatientId: (v: string) => void;
  onPurchaseServiceId: (v: string) => void;
  onPurchaseType: (v: "SINGLE" | "PACKAGE") => void;
  onPurchasePackageSessions: (v: string) => void;
  onPurchasePriceRaw: (v: string) => void;
  onPurchaseNotes: (v: string) => void;
  onRegisterPayment: (v: boolean) => void;
  onPaymentMethod: (v: FinancialTransactionMethod) => void;
  onTxDateStr: (v: string) => void;
  onPurchaseSubmit: (e: React.FormEvent) => void;
  txKind: FinancialTransactionKind;
  txAmountRaw: string;
  txMethod: FinancialTransactionMethod;
  txDescription: string;
  txPatientId: string;
  onTxKind: (v: FinancialTransactionKind) => void;
  onTxAmountRaw: (v: string) => void;
  onTxMethod: (v: FinancialTransactionMethod) => void;
  onTxDescription: (v: string) => void;
  onTxPatientId: (v: string) => void;
  onTxSubmit: (e: React.FormEvent) => void;
  purchaseHistory: PatientPurchasesPayload | null;
  onConsumeSession: (sessionId: string) => void;
  formatBrl: (cents: number) => string;
}) {
  const isMember = financeRole === "MEMBER";

  return (
    <div className="space-y-6">
      {financePlan && (
        <FinanceUnifiedIntake
          intent={intakeIntent}
          onIntentChange={onIntakeIntentChange}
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

      <div className={`grid gap-6 ${isMember ? "" : "lg:grid-cols-2"}`}>
        {!isMember && (
        <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
          <CardHeader>
            <CardTitle>Venda ao paciente</CardTitle>
            <CardDescription>Consulta única ou pacote de sessões do catálogo</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onPurchaseSubmit} className="space-y-3">
              <div>
                <Label htmlFor="pp-patient">Paciente</Label>
                <select
                  id="pp-patient"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm shadow-sm dark:border-border dark:bg-card"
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
                      onChange={(e) => onPaymentMethod(e.target.value as FinancialTransactionMethod)}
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

        <Card className="border-border bg-white shadow-sm dark:border-border dark:bg-card">
          <CardHeader>
            <CardTitle>{isMember ? "Registrar entrada" : "Lançamento avulso"}</CardTitle>
            <CardDescription>
              {isMember
                ? "Receitas vinculadas a um paciente do seu escopo."
                : "Receitas ou despesas fora da venda de pacote (materiais, aluguel pontual, etc.)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onTxSubmit} className="space-y-3">
              {!isMember && (
              <div>
                <Label htmlFor="tv-kind">Tipo</Label>
                <select
                  id="tv-kind"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={txKind}
                  onChange={(e) => onTxKind(e.target.value as FinancialTransactionKind)}
                >
                  <option value="INCOME">{KIND_PT.INCOME}</option>
                  <option value="EXPENSE">{KIND_PT.EXPENSE}</option>
                </select>
              </div>
              )}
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
                <Label htmlFor="tv-patient">{isMember ? "Paciente" : "Paciente (opcional)"}</Label>
                <select
                  id="tv-patient"
                  className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={txPatientId}
                  onChange={(e) => onTxPatientId(e.target.value)}
                  required={isMember}
                >
                  {!isMember && <option value="">— Não aplicável —</option>}
                  {isMember && <option value="">Selecione o paciente</option>}
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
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
                {isMember ? "Registrar entrada" : "Adicionar lançamento"}
              </Button>
            </form>
          </CardContent>
        </Card>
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
                        {s.status === "PENDING" && (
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
