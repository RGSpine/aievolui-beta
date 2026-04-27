"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UpgradeButton } from "@/components/stripe/UpgradeButton";
import { ManageSubscriptionButton } from "@/components/stripe/ManageSubscriptionButton";
import { getCurrentPlan, type GetCurrentPlanResult } from "@/app/actions/billing";
import {
  getPlanLimits,
  type PlanLimits,
  FREE_AI_DOCUMENTS_PER_MONTH,
} from "@/lib/plan-limits";
import { ArrowLeft, Check, Loader2, Zap, Crown } from "lucide-react";

function formatRenewalDate(date: Date | null | undefined): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
}

function formatLimit(value: number): string {
  return value === Infinity ? "Ilimitado" : String(value);
}

/** Benefícios exibidos nos cards (valores numéricos vêm de `plan-limits`). */
function freePlanFeatures(limits: PlanLimits): string[] {
  return [
    `Até ${limits.maxAudioMinutes} min de áudio por evolução`,
    `${formatLimit(limits.maxEvolutions)} evoluções/mês`,
    `${formatLimit(limits.maxPatients)} pacientes`,
    "Áudio, texto e upload de exames/fotos na evolução",
    "Lista de pacientes e resumo clínico básico",
    "Organização manual de pacientes",
    "Estatísticas básicas (totais, períodos, médias)",
    "Exportação em PDF simples",
    `Aba Exames/Documentos no paciente; até ${FREE_AI_DOCUMENTS_PER_MONTH} documentos gerados por IA/mês (UTC)`,
  ];
}

function starterPlanFeatures(limits: PlanLimits): string[] {
  return [
    `Até ${limits.maxAudioMinutes} min de áudio por evolução`,
    `${formatLimit(limits.maxEvolutions)} evoluções/mês`,
    `${formatLimit(limits.maxPatients)} pacientes`,
    "Áudio, texto e upload de exames/fotos na evolução",
    "Perfil Clínico detalhado na aba do paciente",
    "Alerta de homônimos e pacientes parecidos",
    "Estatísticas avançadas, perfil de atuação e metas",
    "Evolução Visual (compartilhamento gráfico gamificado)",
    "Documentos gerados por IA ilimitados (aba Exames/Documentos)",
  ];
}

function proPlanFeatures(limits: PlanLimits): string[] {
  const items: string[] = [
    `Até ${limits.maxAudioMinutes} min de áudio por evolução`,
    `${formatLimit(limits.maxEvolutions)} evoluções/mês`,
    `${formatLimit(limits.maxPatients)} pacientes`,
    "Tudo do plano Starter (inclui Evolução Visual, metas e alertas)",
    "Upload manual na Pasta de Exames (PDF/imagem por paciente), além dos documentos por IA",
  ];
  if (limits.canAnalyzeImages) {
    items.push("Leitura e interpretação de imagens de exames (IA)");
  }
  items.push(
    "Insights baseados em revisões sistemáticas",
    "Agente de WhatsApp e agenda integrados",
    "Suporte prioritário"
  );
  return items;
}

const PRICING = {
  STARTER: { monthly: "49,90", annualPerMonth: "39,90", annualTotal: "478,80" },
  PRO: { monthly: "87,90", annualPerMonth: "69,90", annualTotal: "838,80" },
} as const;

export default function PlanosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
        </div>
      }
    >
      <PlanosContent />
    </Suspense>
  );
}

function PlanosContent() {
  const searchParams = useSearchParams();
  const fromSignup = searchParams.get("from") === "signup";
  const [result, setResult] = useState<GetCurrentPlanResult | null>(null);
  const [isAnnual, setIsAnnual] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponErrorMessage, setCouponErrorMessage] = useState("");

  useEffect(() => {
    const couponFromQuery = (searchParams.get("coupon") ?? "").trim().toUpperCase();
    if (couponFromQuery) {
      setCouponCode(couponFromQuery);
      setCouponErrorMessage("");
    }
  }, [searchParams]);

  useEffect(() => {
    getCurrentPlan()
      .then(setResult)
      .catch(() => setResult({ success: false, plan: "FREE" }));
  }, []);

  const plan = result?.plan ?? "FREE";
  const planInterval = result?.planInterval;
  const isInfluencer = result?.isInfluencer === true;
  const isOwnerLifetimePro = result?.isOwnerLifetimePro === true;
  const isLoading = result === null;
  const interval = isAnnual ? "ANNUAL" : "MONTHLY";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Dashboard
        </Link>

        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Planos
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mb-6">
            Escolha o plano ideal para seu uso do AI.Evolui
          </p>

          {/* Toggle Mensal / Anual */}
          <div className="inline-flex items-center gap-3 p-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setIsAnnual(false)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                !isAnnual
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setIsAnnual(true)}
              className={`relative px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                isAnnual
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Anual
              <span className="absolute -top-1 -right-1 bg-emerald-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                -20%
              </span>
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
          </div>
        ) : (
          <>
            {fromSignup && (
              <Card className="mb-6 bg-blue-500/10 dark:bg-blue-500/20 border-blue-500/30">
                <CardContent className="py-4 text-sm text-blue-700 dark:text-blue-300">
                  <strong>Cadastro realizado!</strong> Escolha seu plano abaixo — você pode assinar agora ou usar o plano gratuito.
                </CardContent>
              </Card>
            )}
            {/* Card Seu plano atual (resumo) */}
            {(plan === "STARTER" || plan === "PRO") && (
              <Card className="mb-8 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                <CardContent className="py-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                      Seu plano atual:
                    </span>
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-semibold bg-violet-500/20 text-violet-600 dark:text-violet-400">
                      {plan === "PRO" ? <Crown className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                      {plan}
                      {planInterval && (
                        <span className="text-xs font-normal opacity-90">
                          ({planInterval === "ANNUAL" ? "Anual" : "Mensal"})
                        </span>
                      )}
                    </span>
                    {result?.currentPeriodEnd && !isInfluencer && !isOwnerLifetimePro && (
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        Renovação em {formatRenewalDate(result.currentPeriodEnd)}
                      </span>
                    )}
                  </div>
                  {isInfluencer ? (
                    <p className="text-sm text-emerald-700 dark:text-emerald-400 text-right max-w-xs sm:max-w-md">
                      Acesso PRO via parceria (Influencer). Sem cobrança e sem portal Stripe.
                    </p>
                  ) : isOwnerLifetimePro ? (
                    <p className="text-sm text-violet-700 dark:text-violet-400 text-right max-w-xs sm:max-w-md">
                      Plano PRO vitalício (dono da plataforma). Sem assinatura Stripe.
                    </p>
                  ) : (
                    <ManageSubscriptionButton className="w-auto shrink-0 bg-white text-black border-slate-300 hover:bg-slate-100 hover:text-black dark:bg-white dark:text-black dark:border-slate-300 dark:hover:bg-slate-100" />
                  )}
                </CardContent>
              </Card>
            )}

            {/* Pricing cards */}
            <div className="grid md:grid-cols-3 gap-6">
              {/* FREE */}
              <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                    <Check className="w-5 h-5 text-slate-500" />
                    Free
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Para experimentar e conhecer o AI.Evolui
                  </CardDescription>
                  <div className="mt-4">
                    <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                      R$ 0
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 text-sm ml-1">/mês</span>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-3 text-slate-600 dark:text-slate-400 mb-6">
                    {freePlanFeatures(getPlanLimits("FREE")).map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    {plan === "FREE" && fromSignup ? (
                      <Button
                        variant="outline"
                        className="w-full dark:text-slate-900 dark:hover:text-slate-900"
                        asChild
                      >
                        <Link href="/dashboard">Escolher Free</Link>
                      </Button>
                    ) : plan === "FREE" ? (
                      <div className="py-2 text-center text-sm text-slate-500 dark:text-slate-400">
                        Plano atual
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full bg-white text-black border-slate-300 dark:bg-white dark:text-black dark:border-slate-300 disabled:opacity-100 disabled:text-black"
                        disabled
                      >
                        Plano atual
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* STARTER */}
              <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                    <Zap className="w-5 h-5 text-amber-500" />
                    Starter
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Tração e engajamento na prática clínica
                  </CardDescription>
                  <div className="mt-4">
                    {isAnnual ? (
                      <>
                        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                          R$ {PRICING.STARTER.annualPerMonth}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-sm ml-1">/mês</span>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Cobrado anualmente: R$ {PRICING.STARTER.annualTotal}
                        </p>
                      </>
                    ) : (
                      <>
                        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                          R$ {PRICING.STARTER.monthly}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-sm ml-1">/mês</span>
                      </>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-3 text-slate-600 dark:text-slate-400 mb-6">
                    {starterPlanFeatures(getPlanLimits("STARTER")).map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    {plan === "STARTER" ? (
                      <ManageSubscriptionButton />
                    ) : plan === "FREE" ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(event) => {
                            setCouponCode(event.target.value.toUpperCase());
                            setCouponErrorMessage("");
                          }}
                          placeholder="Cupom (opcional)"
                          className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 uppercase"
                        />
                        {couponErrorMessage ? (
                          <p className="text-xs text-rose-500 dark:text-rose-400">
                            {couponErrorMessage}
                          </p>
                        ) : null}
                        <UpgradeButton
                          planType="STARTER"
                          interval={interval}
                          couponCode={couponCode}
                          onCouponAlreadyUsed={() =>
                            setCouponErrorMessage("Você já usou seu cupom único.")
                          }
                          className="w-full bg-amber-600 hover:bg-amber-700 text-white"
                        >
                          Assinar Starter
                        </UpgradeButton>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full bg-white text-black border-slate-300 dark:bg-white dark:text-black dark:border-slate-300 disabled:opacity-100 disabled:text-black"
                        disabled
                      >
                        Upgrade para Pro
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* PRO - Destaque */}
              <Card className="bg-white dark:bg-slate-900 border-2 border-violet-500 dark:border-violet-500 flex flex-col shadow-lg shadow-violet-500/10 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-violet-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                  Recomendado
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                    <Crown className="w-5 h-5 text-violet-500" />
                    Pro
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Escala e clínica inteligente
                  </CardDescription>
                  <div className="mt-4">
                    {isAnnual ? (
                      <>
                        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                          R$ {PRICING.PRO.annualPerMonth}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-sm ml-1">/mês</span>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Cobrado anualmente: R$ {PRICING.PRO.annualTotal}
                        </p>
                      </>
                    ) : (
                      <>
                        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                          R$ {PRICING.PRO.monthly}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-sm ml-1">/mês</span>
                      </>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-3 text-slate-600 dark:text-slate-400 mb-6">
                    {proPlanFeatures(getPlanLimits("PRO")).map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    {plan === "PRO" ? (
                      isInfluencer ? (
                        <p className="text-center text-sm text-emerald-700 dark:text-emerald-400 py-2">
                          Seu PRO é via parceria (Influencer).
                        </p>
                      ) : (
                        <ManageSubscriptionButton />
                      )
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(event) => {
                            setCouponCode(event.target.value.toUpperCase());
                            setCouponErrorMessage("");
                          }}
                          placeholder="Cupom (opcional)"
                          className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 uppercase"
                        />
                        {couponErrorMessage ? (
                          <p className="text-xs text-rose-500 dark:text-rose-400">
                            {couponErrorMessage}
                          </p>
                        ) : null}
                        <UpgradeButton
                          planType="PRO"
                          interval={interval}
                          couponCode={couponCode}
                          onCouponAlreadyUsed={() =>
                            setCouponErrorMessage("Você já usou seu cupom único.")
                          }
                          className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white"
                        >
                          Assinar Pro
                        </UpgradeButton>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
