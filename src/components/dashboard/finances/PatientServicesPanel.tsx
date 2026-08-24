"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FinanceFormIntakeToolbar } from "./FinanceFormIntakeToolbar";
import { formatBrlFromCents, rawMoneyToCents, todayInput } from "./finance-format";
import {
  consumePatientPurchaseSessionsByDates,
  consumeServiceSessionManual,
  createFinancialTransaction,
  createPatientPurchase,
  listPatientPurchases,
  listProfessionalServices,
} from "@/app/actions/clinic-finances";
import { getMyPlanLimits } from "@/app/actions/billing";
import { PremiumFeatureTeaserCard } from "@/components/premium/PremiumFeatureTeaserCard";
import type { FinancialTransactionMethod } from "@prisma/client";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";
import { toast } from "sonner";
import {
  dismissCommercialPlanReminder,
  readCommercialPlanReminder,
  type CommercialPlanReminderPayload,
} from "@/lib/evolution-commercial-plan";
import { buildFinanceDeepLink } from "@/lib/finance/finance-deep-link";
import { ServiceSpaceSelect } from "./ServiceSpaceSelect";

const METHOD_LABELS: Record<FinancialTransactionMethod, string> = {
  PIX: "PIX",
  CASH: "Dinheiro",
  CARD: "Cartão",
  TRANSFER: "Transferência",
  OTHER: "Outro",
};

function newCommandKey(): string {
  return `patient-sale:${Date.now()}:${Math.random().toString(36).slice(2)}`;
}

type ServiceDraft = {
  key: string;
  serviceId: string;
  purchaseType: "SINGLE" | "PACKAGE";
  sessionCount: string;
  priceRaw: string;
  notes: string;
  /** yyyy-mm-dd das sessões já realizadas (áudio). */
  performedSessionDates: string[];
};

type ServicesResult = NonNullable<Extract<
  Awaited<ReturnType<typeof listProfessionalServices>>,
  { success: true }
>["data"]>;
type PurchasesResult = NonNullable<Extract<
  Awaited<ReturnType<typeof listPatientPurchases>>,
  { success: true }
>["data"]>;

export function PatientServicesPanel({
  patientId,
  patientName,
}: {
  patientId: string;
  patientName: string;
}) {
  const [services, setServices] = useState<ServicesResult>([]);
  const [purchases, setPurchases] = useState<PurchasesResult>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [serviceToAddId, setServiceToAddId] = useState("");
  const [drafts, setDrafts] = useState<ServiceDraft[]>([]);
  /** Rascunho de baixa de sessões em plano já existente (áudio). */
  const [sessionUpdateDraft, setSessionUpdateDraft] = useState<{
    purchaseId: string;
    dates: string[];
    summary: string | null;
  } | null>(null);
  const [sessionDates, setSessionDates] = useState<Record<string, string>>({});
  const [registerPayment, setRegisterPayment] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<FinancialTransactionMethod>("PIX");
  const [paymentDate, setPaymentDate] = useState(todayInput);
  /** Compra com pagamento pendente em modo «receber agora» (não mistura com nova venda). */
  const [collectingPurchaseId, setCollectingPurchaseId] = useState<string | null>(null);
  const [collectMethod, setCollectMethod] = useState<FinancialTransactionMethod>("PIX");
  const [collectDate, setCollectDate] = useState(todayInput);
  const [collectPriceRaw, setCollectPriceRaw] = useState("");
  const [financePlan, setFinancePlan] = useState<{
    maxAudioMinutes: number;
    officeFinanceAllowsImageUpload: boolean;
    canUseOfficeFinance: boolean;
  } | null>(null);
  const [planReminder, setPlanReminder] = useState<CommercialPlanReminderPayload | null>(null);
  const [saleSpaceId, setSaleSpaceId] = useState("");

  const activeServices = useMemo(
    () =>
      (services ?? []).filter((service) => {
        if (!service.active) return false;
        if (!saleSpaceId) return true;
        return (
          service.serviceSpaceId === saleSpaceId || service.serviceSpaceId == null
        );
      }),
    [services, saleSpaceId],
  );

  const load = useCallback(async () => {
    const [serviceResult, purchaseResult, planResult] = await Promise.all([
      listProfessionalServices(),
      listPatientPurchases(patientId),
      getMyPlanLimits(),
    ]);
    if (serviceResult.success) {
      setServices(serviceResult.data ?? []);
    } else {
      toast.error(serviceResult.error);
    }
    if (purchaseResult.success) {
      setPurchases(purchaseResult.data ?? []);
    } else {
      toast.error(purchaseResult.error);
    }
    if (planResult.success && planResult.limits) {
      setFinancePlan({
        maxAudioMinutes: planResult.limits.maxAudioMinutes,
        officeFinanceAllowsImageUpload: Boolean(planResult.officeFinanceAllowsImageUpload),
        canUseOfficeFinance: planResult.canUseOfficeFinance === true,
      });
    } else {
      // Plano resolvido sem acesso (ou falha) — evita teaser falso e loading eterno.
      setFinancePlan({
        maxAudioMinutes: 5,
        officeFinanceAllowsImageUpload: false,
        canUseOfficeFinance: false,
      });
    }
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPlanReminder(readCommercialPlanReminder(patientId));
  }, [patientId]);

  function dismissPlanReminder() {
    dismissCommercialPlanReminder(patientId);
    setPlanReminder(null);
  }

  function addServiceToSelection(serviceId = serviceToAddId) {
    const selected = activeServices.find((service) => service.id === serviceId);
    if (!selected) {
      toast.error("Selecione um serviço ativo do catálogo.");
      return;
    }
    if (drafts.some((draft) => draft.serviceId === serviceId)) {
      toast.info("Este serviço já está na seleção.");
      return;
    }
    setDrafts((current) => [
      ...current,
      {
        key: newCommandKey(),
        serviceId: selected.id,
        purchaseType: "SINGLE",
        sessionCount: "10",
        priceRaw: (selected.defaultPriceCents / 100).toFixed(2).replace(".", ","),
        notes: "",
        performedSessionDates: [],
      },
    ]);
    setServiceToAddId("");
  }

  function updateDraft(key: string, patch: Partial<Omit<ServiceDraft, "key" | "serviceId">>) {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
  }

  function applyEnvelope(envelope: OfficeFinanceExtractionEnvelope) {
    envelope.warnings.forEach((warning) => toast.warning(warning, { duration: 7000 }));
    if (envelope.model.recordType !== "patient_sale") {
      toast.error("A informação não foi reconhecida como serviço ou plano para o paciente.");
      return;
    }
    if (envelope.resolvedPatientId && envelope.resolvedPatientId !== patientId) {
      toast.warning(
        `A mídia menciona outro paciente. O registro continuará fixado em ${patientName}; revise antes de confirmar.`,
        { duration: 8000 },
      );
    }

    const dates = envelope.suggestedPerformedSessionYyyyMmDd;
    if (envelope.suggestedSaleAction === "mark_sessions_done") {
      if (dates.length === 0) {
        toast.error("Não foi possível reconhecer as datas das sessões a marcar como realizadas.");
        return;
      }
      const withPending = purchases.filter((row) => row.pendingCount > 0);
      if (withPending.length === 0) {
        toast.error("Este paciente não tem sessões pendentes em planos existentes.");
        return;
      }
      const resolvedService = envelope.resolvedProfessionalServiceId
        ? activeServices.find((service) => service.id === envelope.resolvedProfessionalServiceId)
        : null;
      const serviceName = resolvedService?.name?.toLowerCase() ?? "";
      const matched = serviceName
        ? withPending.find((row) =>
            row.purchase.serviceName.toLowerCase().includes(serviceName) ||
            serviceName.includes(row.purchase.serviceName.toLowerCase()),
          )
        : null;
      const chosen = matched ?? withPending[0]!;
      setDrafts([]);
      setSessionUpdateDraft({
        purchaseId: chosen.purchase.id,
        dates,
        summary: envelope.model.narrativeSummaryPt ?? null,
      });
      toast.success(
        `Pronto para marcar ${dates.length} sessão(ões) como realizadas em «${chosen.purchase.serviceName}». Confirme abaixo.`,
      );
      return;
    }

    setSessionUpdateDraft(null);
    const resolvedService = envelope.resolvedProfessionalServiceId
      ? activeServices.find(
          (service) => service.id === envelope.resolvedProfessionalServiceId,
        )
      : null;
    const targetServiceId = resolvedService?.id ?? drafts[0]?.serviceId;
    if (!targetServiceId) {
      toast.error("Selecione ao menos um serviço antes de aplicar o rascunho.");
      return;
    }
    const type = envelope.model.purchaseTypeGuess ?? "SINGLE";
    setDrafts((current) => {
      const hasTarget = current.some((draft) => draft.serviceId === targetServiceId);
      const base = hasTarget
        ? current
        : [
            ...current,
            {
              key: newCommandKey(),
              serviceId: targetServiceId,
              purchaseType: "SINGLE" as const,
              sessionCount: "10",
              priceRaw: ((resolvedService?.defaultPriceCents ?? 0) / 100)
                .toFixed(2)
                .replace(".", ","),
              notes: "",
              performedSessionDates: [],
            },
          ];
      return base.map((draft) =>
        draft.serviceId === targetServiceId
          ? {
              ...draft,
              purchaseType: type,
              ...(envelope.suggestedAgreedPriceCents != null
                ? {
                    priceRaw: (envelope.suggestedAgreedPriceCents / 100)
                      .toFixed(2)
                      .replace(".", ","),
                  }
                : {}),
              ...(type === "PACKAGE" && envelope.model.packageSessionsGuess
                ? { sessionCount: String(envelope.model.packageSessionsGuess) }
                : {}),
              ...(envelope.model.narrativeSummaryPt
                ? { notes: envelope.model.narrativeSummaryPt }
                : {}),
              ...(envelope.suggestedPerformedSessionYyyyMmDd.length > 0
                ? { performedSessionDates: envelope.suggestedPerformedSessionYyyyMmDd }
                : {}),
            }
          : draft,
      );
    });
    if (envelope.model.registerSalePaymentGuess != null) {
      setRegisterPayment(envelope.model.registerSalePaymentGuess);
    }
    if (envelope.model.paymentMethodGuess) {
      setPaymentMethod(envelope.model.paymentMethodGuess);
    }
    if (envelope.suggestedOccurredYyyyMmDd) {
      setPaymentDate(envelope.suggestedOccurredYyyyMmDd);
    }
    const performedN = envelope.suggestedPerformedSessionYyyyMmDd.length;
    toast.success(
      performedN > 0
        ? `Rascunho preenchido com ${performedN} sessão(ões) já realizada(s). Revise antes de registrar.`
        : "Rascunho preenchido. Revise antes de registrar.",
    );
  }


  async function confirmSessionUpdate() {
    if (!sessionUpdateDraft) return;
    setBusy(true);
    try {
      const result = await consumePatientPurchaseSessionsByDates({
        purchaseId: sessionUpdateDraft.purchaseId,
        dates: sessionUpdateDraft.dates,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      const { consumed, skipped } = result.data ?? { consumed: 0, skipped: 0 };
      toast.success(
        skipped > 0
          ? `${consumed} sessão(ões) marcadas; ${skipped} data(s) sem sessão pendente restante.`
          : `${consumed} sessão(ões) marcadas como realizadas.`,
      );
      setSessionUpdateDraft(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

    async function submitPurchase(event: React.FormEvent) {
    event.preventDefault();
    if (drafts.length === 0) {
      toast.error("Adicione ao menos um serviço do catálogo.");
      return;
    }
    const prepared = drafts.map((draft) => ({
      draft,
      cents: rawMoneyToCents(draft.priceRaw),
      sessions:
        draft.purchaseType === "PACKAGE" ? Number(draft.sessionCount) || 0 : 1,
    }));
    const invalid = prepared.find(
      ({ draft, cents, sessions }) =>
        cents == null ||
        cents <= 0 ||
        (draft.purchaseType === "PACKAGE" && (sessions < 2 || sessions > 200)),
    );
    if (invalid) {
      toast.error("Revise o valor e a quantidade de sessões dos serviços selecionados.");
      return;
    }
    setBusy(true);
    try {
      for (const { draft, cents, sessions } of prepared) {
        const result = await createPatientPurchase({
          patientId,
          professionalServiceId: draft.serviceId,
          type: draft.purchaseType,
          sessionCountTotal: sessions,
          agreedPriceCents: cents,
          notes: draft.notes || undefined,
          registerIncomePayment: registerPayment,
          paymentMethod: registerPayment ? paymentMethod : undefined,
          paymentOccurredAt: registerPayment
            ? new Date(`${paymentDate}T12:00:00`)
            : undefined,
          idempotencyKey: draft.key,
          // Omitir = herdar do serviço no server; id explícito sobrescreve.
          ...(saleSpaceId.trim() ? { serviceSpaceId: saleSpaceId.trim() } : {}),
          ...(draft.performedSessionDates.length > 0
            ? {
                preConsumedSessions: draft.performedSessionDates.map((ymd) => ({
                  consumedAt: new Date(`${ymd}T12:00:00`),
                })),
              }
            : {}),
        });
        if (!result.success) {
          const serviceName =
            services.find((service) => service.id === draft.serviceId)?.name ??
            "Serviço";
          toast.error(`${serviceName}: ${result.error}`);
          await load();
          return;
        }
      }
      toast.success(
        drafts.length === 1
          ? registerPayment
            ? "Serviço vinculado e entrada registrada no Consultório Financeiro."
            : "Serviço vinculado ao paciente (pagamento pendente — registre a entrada no Consultório Financeiro)."
          : registerPayment
            ? `${drafts.length} serviços vinculados com entradas no Consultório Financeiro.`
            : `${drafts.length} serviços vinculados (pagamento pendente no caixa).`,
      );
      dismissPlanReminder();
      setDrafts([]);
      setServiceToAddId("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function consumeSession(sessionId: string) {
    const selectedDate = sessionDates[sessionId] ?? todayInput();
    setBusy(true);
    try {
      const result = await consumeServiceSessionManual({
        sessionId,
        consumedAt: new Date(`${selectedDate}T12:00:00`),
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Sessão marcada como realizada na data informada.");
      setSessionDates((current) => {
        const next = { ...current };
        delete next[sessionId];
        return next;
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  function openCollectPayment(row: PurchasesResult[number]) {
    setCollectingPurchaseId(row.purchase.id);
    setCollectMethod("PIX");
    setCollectDate(todayInput());
    setCollectPriceRaw(
      row.purchase.agreedPriceCents > 0
        ? (row.purchase.agreedPriceCents / 100).toFixed(2).replace(".", ",")
        : "",
    );
  }

  async function submitCollectPayment(row: PurchasesResult[number]) {
    if (row.hasIncomePayment) {
      toast.info("Esta compra já está paga no caixa.");
      setCollectingPurchaseId(null);
      return;
    }
    const cents = rawMoneyToCents(collectPriceRaw);
    if (cents == null || cents <= 0) {
      toast.error("Informe um valor válido para o recebimento.");
      return;
    }
    setBusy(true);
    try {
      const result = await createFinancialTransaction({
        kind: "INCOME",
        amountCents: cents,
        occurredAt: new Date(`${collectDate}T12:00:00`),
        method: collectMethod,
        patientId,
        purchaseId: row.purchase.id,
        description: `Recebimento — ${row.purchase.serviceName}`,
        source: "MANUAL",
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Entrada registrada no Consultório Financeiro e vinculada à compra.");
      setCollectingPurchaseId(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <PremiumFeatureTeaserCard
      featureId="office-finance"
      allowed={financePlan?.canUseOfficeFinance === true}
      pending={financePlan === null}
    >
    <Card className="border-border bg-white shadow-sm dark:bg-card">
      <CardHeader>
        <CardTitle>Serviços e plano de tratamento</CardTitle>
        <CardDescription>
          Vincule serviços do catálogo a {patientName}. O mesmo registro alimenta o
          Consultório Financeiro, a Agenda e o controle de sessões.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {purchases.filter((r) => !r.hasIncomePayment).length > 0 && (
          <div
            className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground"
            role="status"
          >
            <p className="font-medium">
              {purchases.filter((r) => !r.hasIncomePayment).length} compra(s) com pagamento
              pendente
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Registre o recebimento abaixo ou veja o lembrete no{" "}
              <Link
                href={buildFinanceDeepLink({
                  tab: "analisar",
                  action: "pending",
                  patientId,
                })}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Consultório Financeiro
              </Link>
              .
            </p>
          </div>
        )}
        {planReminder ? (
          <div
            className="relative rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 pr-10 text-sm text-foreground"
            role="status"
          >
            <button
              type="button"
              className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground hover:bg-warning/20 hover:text-foreground"
              aria-label="Fechar lembrete"
              onClick={dismissPlanReminder}
            >
              <X className="h-4 w-4" />
            </button>
            <p className="font-medium">Lembrete da evolução</p>
            <p className="mt-1 text-muted-foreground">
              Foi mencionado que {patientName} contratou{" "}
              {planReminder.purchaseType === "PACKAGE" || (planReminder.sessionCount ?? 0) >= 2
                ? `um plano${planReminder.sessionCount ? ` de ${planReminder.sessionCount} sessões` : ""}`
                : "um serviço"}
              {planReminder.serviceNameHint
                ? ` («${planReminder.serviceNameHint}»)`
                : ""}
              , mas o catálogo ainda não tinha match. Cadastre/selecione o serviço abaixo e
              salve o vínculo para liberar a Agenda.
            </p>
            {activeServices.length === 0 ? (
              <p className="mt-2">
                <Link
                  href="/dashboard/finances"
                  className="font-medium text-foreground underline underline-offset-2"
                >
                  Abrir Consultório Financeiro para cadastrar o serviço
                </Link>
              </p>
            ) : null}
          </div>
        ) : null}

        {financePlan && (
          <FinanceFormIntakeToolbar
            target="purchase"
            allowText
            allowImageUpload={financePlan.officeFinanceAllowsImageUpload}
            maxAudioMinutes={financePlan.maxAudioMinutes}
            disabled={busy}
            hint="Áudio/texto: criar plano novo OU marcar sessões já feitas (ex.: «marcar como realizadas 08 e 16 de julho» ou «realizou nos dias 07, 09, 14… de julho»). Só preenche rascunho."
            onEnvelope={applyEnvelope}
          />
        )}

        {sessionUpdateDraft ? (
          <div className="rounded-lg border border-clinical/40 bg-clinical/5 p-4 text-sm">
            <p className="font-medium text-foreground">Atualizar sessões de plano existente</p>
            <p className="mt-1 text-muted-foreground">
              O áudio pediu para marcar sessões já realizadas — nada será salvo sem sua confirmação.
            </p>
            {sessionUpdateDraft.summary ? (
              <p className="mt-2 text-xs text-muted-foreground">{sessionUpdateDraft.summary}</p>
            ) : null}
            <div className="mt-3 space-y-2">
              <Label htmlFor="session-update-purchase">Plano / pacote</Label>
              <select
                id="session-update-purchase"
                className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:bg-card"
                value={sessionUpdateDraft.purchaseId}
                onChange={(event) =>
                  setSessionUpdateDraft((current) =>
                    current ? { ...current, purchaseId: event.target.value } : current,
                  )
                }
                disabled={busy}
              >
                {purchases
                  .filter((row) => row.pendingCount > 0)
                  .map((row) => (
                    <option key={row.purchase.id} value={row.purchase.id}>
                      {row.purchase.serviceName} · {row.pendingCount} pendente(s)
                    </option>
                  ))}
              </select>
            </div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
              {sessionUpdateDraft.dates.map((ymd) => {
                const [y, m, d] = ymd.split("-");
                const label = y && m && d ? `${d}/${m}/${y}` : ymd;
                return <li key={ymd}>{label}</li>;
              })}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" disabled={busy} onClick={() => void confirmSessionUpdate()}>
                Confirmar sessões realizadas
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setSessionUpdateDraft(null)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}

        <form onSubmit={submitPurchase} className="space-y-5">
          <ServiceSpaceSelect
            id="patient-sale-space"
            value={saleSpaceId}
            onChange={(id) => {
              setSaleSpaceId(id);
              setServiceToAddId("");
            }}
            label="Espaço desta venda"
          />
          <div>
            <Label htmlFor="patient-service">Serviços disponíveis no catálogo</Label>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <select
                id="patient-service"
                className="flex h-10 min-w-0 flex-1 rounded-md border border-border bg-white px-3 text-sm dark:bg-card"
                value={serviceToAddId}
                onChange={(event) => setServiceToAddId(event.target.value)}
                disabled={loading || activeServices.length === 0}
              >
                <option value="">
                  {loading
                    ? "Carregando catálogo…"
                    : activeServices.length === 0
                      ? "Nenhum serviço neste espaço"
                      : "Selecione um serviço"}
                </option>
                {activeServices.map((service) => {
                  const alreadySelected = drafts.some(
                    (draft) => draft.serviceId === service.id,
                  );
                  return (
                    <option
                      key={service.id}
                      value={service.id}
                      disabled={alreadySelected}
                    >
                      {service.name} · {formatBrlFromCents(service.defaultPriceCents)}
                      {alreadySelected ? " (já selecionado)" : ""}
                    </option>
                  );
                })}
              </select>
              <Button
                type="button"
                variant="outline"
                disabled={!serviceToAddId || busy}
                onClick={() => addServiceToSelection()}
              >
                <Plus className="mr-2 h-4 w-4" aria-hidden />
                Adicionar à seleção
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              O catálogo é somente leitura nesta ficha. Você pode selecionar mais de um
              serviço antes de confirmar.
            </p>
            {activeServices.length === 0 && !loading && (
              <div className="mt-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                Nenhum serviço ativo no catálogo.{" "}
                <Link
                  href="/dashboard/finances?tab=catalogo"
                  className="font-medium text-clinical underline"
                >
                  Abrir o Catálogo no Consultório Financeiro
                </Link>
              </div>
            )}
          </div>

          {drafts.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">
                Serviços que serão vinculados ({drafts.length})
              </h3>
              {drafts.map((draft, index) => {
                const service = services.find(
                  (candidate) => candidate.id === draft.serviceId,
                );
                return (
                  <div
                    key={draft.key}
                    className="rounded-lg border border-border bg-muted/20 p-4"
                  >
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">
                          {index + 1}. {service?.name ?? "Serviço"}
                        </p>
                        {service?.description && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {service.description}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remover ${service?.name ?? "serviço"} da seleção`}
                        disabled={busy}
                        onClick={() =>
                          setDrafts((current) =>
                            current.filter((item) => item.key !== draft.key),
                          )
                        }
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <Label htmlFor={`patient-service-price-${draft.key}`}>
                          Valor combinado (R$)
                        </Label>
                        <Input
                          id={`patient-service-price-${draft.key}`}
                          inputMode="decimal"
                          value={draft.priceRaw}
                          onChange={(event) =>
                            updateDraft(draft.key, { priceRaw: event.target.value })
                          }
                        />
                      </div>
                      <div className="flex items-center gap-4 pt-6">
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name={`patientPurchaseType-${draft.key}`}
                            checked={draft.purchaseType === "SINGLE"}
                            onChange={() =>
                              updateDraft(draft.key, { purchaseType: "SINGLE" })
                            }
                          />
                          Serviço avulso
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name={`patientPurchaseType-${draft.key}`}
                            checked={draft.purchaseType === "PACKAGE"}
                            onChange={() =>
                              updateDraft(draft.key, { purchaseType: "PACKAGE" })
                            }
                          />
                          Plano/pacote
                        </label>
                      </div>
                      {draft.purchaseType === "PACKAGE" && (
                        <div>
                          <Label htmlFor={`patient-service-sessions-${draft.key}`}>
                            Total de sessões/atendimentos
                          </Label>
                          <Input
                            id={`patient-service-sessions-${draft.key}`}
                            type="number"
                            min={2}
                            max={200}
                            value={draft.sessionCount}
                            onChange={(event) =>
                              updateDraft(draft.key, {
                                sessionCount: event.target.value,
                              })
                            }
                          />
                        </div>
                      )}
                      <div
                        className={
                          draft.purchaseType === "PACKAGE" ? "" : "md:col-span-2"
                        }
                      >
                        <Label htmlFor={`patient-service-notes-${draft.key}`}>
                          Observações
                        </Label>
                        <Textarea
                          id={`patient-service-notes-${draft.key}`}
                          value={draft.notes}
                          onChange={(event) =>
                            updateDraft(draft.key, { notes: event.target.value })
                          }
                          rows={2}
                        />
                      </div>
                      {draft.performedSessionDates.length > 0 ? (
                        <div className="md:col-span-2 rounded-md border border-clinical/30 bg-clinical/5 p-3 text-sm">
                          <p className="font-medium text-foreground">
                            Sessões já realizadas (do áudio) — serão marcadas ao confirmar
                          </p>
                          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                            {draft.performedSessionDates.map((ymd) => {
                              const [y, m, d] = ymd.split("-");
                              const label =
                                y && m && d ? `${d}/${m}/${y}` : ymd;
                              return <li key={ymd}>{label}</li>;
                            })}
                          </ul>
                          <button
                            type="button"
                            className="mt-2 text-xs text-clinical underline"
                            onClick={() =>
                              updateDraft(draft.key, { performedSessionDates: [] })
                            }
                          >
                            Limpar datas realizadas (deixar todas pendentes)
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {drafts.length > 0 && (
            <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  type="checkbox"
                  checked={registerPayment}
                  onChange={(event) => setRegisterPayment(event.target.checked)}
                />
                Pagamento já recebido — registrar uma entrada para cada serviço
              </label>
              {registerPayment && (
                <>
                  <div>
                    <Label htmlFor="patient-service-method">Forma de pagamento</Label>
                    <select
                      id="patient-service-method"
                      className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:bg-card"
                      value={paymentMethod}
                      onChange={(event) =>
                        setPaymentMethod(event.target.value as FinancialTransactionMethod)
                      }
                    >
                      {Object.entries(METHOD_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="patient-service-payment-date">Data do recebimento</Label>
                    <Input
                      id="patient-service-payment-date"
                      type="date"
                      value={paymentDate}
                      onChange={(event) => setPaymentDate(event.target.value)}
                    />
                  </div>
                </>
              )}
              <div className="md:col-span-2">
                <Button type="submit" disabled={busy}>
                  {busy
                    ? "Registrando…"
                    : drafts.length === 1
                      ? "Vincular serviço ao paciente"
                      : `Vincular ${drafts.length} serviços ao paciente`}
                </Button>
              </div>
            </div>
          )}
        </form>

        <div className="border-t pt-5">
          <h3 className="font-semibold">Histórico e sessões</h3>
          {loading ? (
            <p className="mt-2 text-sm text-muted-foreground">Carregando serviços…</p>
          ) : !purchases?.length ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Nenhum serviço vinculado a este paciente.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {purchases.map((row) => (
                <li key={row.purchase.id} className="rounded-lg border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{row.purchase.serviceName}</span>
                    <Badge variant="outline">
                      {row.purchase.type === "SINGLE" ? "Avulso" : "Plano/pacote"}
                    </Badge>
                    <span className="text-sm text-muted-foreground">
                      {formatBrlFromCents(row.purchase.agreedPriceCents)}
                    </span>
                    <Badge variant="outline">
                      {row.hasIncomePayment ? "Pago no caixa" : "Pagamento pendente"}
                    </Badge>
                    {!row.hasIncomePayment && collectingPurchaseId !== row.purchase.id && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7"
                        disabled={busy}
                        onClick={() => openCollectPayment(row)}
                      >
                        Registrar pagamento
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.consumedCount} de {row.sessions.length} realizada(s) ·{" "}
                    {row.pendingCount} pendente(s) ·{" "}
                    {new Date(row.purchase.purchasedAt).toLocaleDateString("pt-BR")}
                  </p>
                  {!row.hasIncomePayment && collectingPurchaseId === row.purchase.id && (
                    <div className="mt-3 space-y-3 rounded-md border border-dashed border-border bg-muted/40 p-3">
                      <p className="text-xs text-muted-foreground">
                        Registra uma entrada no Consultório Financeiro ligada a esta
                        compra — não cria nova venda nem altera sessões.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <Label htmlFor={`collect-price-${row.purchase.id}`}>
                            Valor (R$)
                          </Label>
                          <Input
                            id={`collect-price-${row.purchase.id}`}
                            inputMode="decimal"
                            value={collectPriceRaw}
                            onChange={(event) => setCollectPriceRaw(event.target.value)}
                          />
                        </div>
                        <div>
                          <Label htmlFor={`collect-method-${row.purchase.id}`}>
                            Forma
                          </Label>
                          <select
                            id={`collect-method-${row.purchase.id}`}
                            className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:bg-card"
                            value={collectMethod}
                            onChange={(event) =>
                              setCollectMethod(
                                event.target.value as FinancialTransactionMethod,
                              )
                            }
                          >
                            {Object.entries(METHOD_LABELS).map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <Label htmlFor={`collect-date-${row.purchase.id}`}>Data</Label>
                          <Input
                            id={`collect-date-${row.purchase.id}`}
                            type="date"
                            max={todayInput()}
                            value={collectDate}
                            onChange={(event) => setCollectDate(event.target.value)}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void submitCollectPayment(row)}
                        >
                          {busy ? "Registrando…" : "Confirmar no caixa"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setCollectingPurchaseId(null)}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}
                  <div className="mt-3 space-y-2">
                    {row.sessions.map((session) => (
                      <div
                        key={session.id}
                        className="flex flex-col gap-2 rounded-md bg-muted px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="font-medium">
                          Sessão {session.sequence}:{" "}
                          {session.status === "CONSUMED"
                            ? `realizada em ${
                                session.consumedAt
                                  ? new Date(session.consumedAt).toLocaleDateString("pt-BR")
                                  : "data não informada"
                              }`
                            : "pendente"}
                        </span>
                        {session.status === "PENDING" && (
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <Label
                              htmlFor={`session-date-${session.id}`}
                              className="sr-only"
                            >
                              Data da realização da sessão {session.sequence}
                            </Label>
                            <Input
                              id={`session-date-${session.id}`}
                              type="date"
                              max={todayInput()}
                              className="h-8 w-full bg-background text-xs sm:w-40"
                              value={sessionDates[session.id] ?? todayInput()}
                              onChange={(event) =>
                                setSessionDates((current) => ({
                                  ...current,
                                  [session.id]: event.target.value,
                                }))
                              }
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-8"
                              disabled={busy}
                              onClick={() => void consumeSession(session.id)}
                            >
                              Marcar realizada
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
    </PremiumFeatureTeaserCard>
  );
}
