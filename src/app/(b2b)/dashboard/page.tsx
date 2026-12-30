"use client";

import { useState, useEffect, useRef, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Users, Mic, Activity, LogOut, Loader2, Shield, User, MessageSquareText, FileStack, CalendarDays, Lightbulb, Check, Zap, Crown, Wallet, Bot } from "lucide-react";
import { performClientLogout } from "@/lib/auth/client-logout";
import { getDashboardData } from "@/app/actions/billing";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { buildRecordingTipSteps, recordingAudioLimitBulletText } from "@/lib/recording-tip-steps";
import { PlanUsageNearLimitBanner } from "@/components/dashboard/PlanUsageNearLimitBanner";
import { FeedbackPromptDialog } from "@/components/dashboard/FeedbackPromptDialog";
import { DashboardHubStagger } from "@/components/dashboard/DashboardHubStagger";
import { TeamSetupNudge } from "@/components/dashboard/team/TeamSetupNudge";
import { DASHBOARD_HOME_TITLE } from "@/lib/dashboard-nav-pages";
import { EsterFeatureTitle } from "@/components/dashboard/clinical-chat/EsterFeatureTitle";
import { ESTER_NAV_DESCRIPTION } from "@/lib/clinical-chat/ester-branding";
import { getPlanUsageWarnings, type PlanUsageMetrics } from "@/lib/plan-usage-banner";
import { planDisplayName, type PlanTier } from "@/lib/plan-tier";

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const checkoutToastShown = useRef(false);

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [totalPatients, setTotalPatients] = useState(0);
  const [totalEvolutions, setTotalEvolutions] = useState(0);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [plan, setPlan] = useState<PlanTier | null>(null);
  /** Minutos por gravação (servidor); default FREE até carregar. */
  const [maxAudioMinutes, setMaxAudioMinutes] = useState(0.5);
  const [planUsage, setPlanUsage] = useState<PlanUsageMetrics | null>(null);
  const [isOwnerLifetimePro, setIsOwnerLifetimePro] = useState(false);
  /** Última imagem das dicas: zoom por clique até novo clique ou sair da área da figura. */
  const [recordingTipLastImagePinned, setRecordingTipLastImagePinned] =
    useState(false);

  const canOpenOfficeFinance =
    isOwnerLifetimePro ||
    plan === "PREMIUM" ||
    plan === "CONSULTORIO" ||
    plan === "CLINICA";
  const canOpenYieldManagement = canOpenOfficeFinance;

  // Toast ao retornar do checkout Stripe
  useEffect(() => {
    const checkout = searchParams.get("checkout");
    if (!checkout || checkoutToastShown.current) return;
    checkoutToastShown.current = true;
    if (checkout === "success") {
      toast.success("Assinatura concluída! Seu plano será atualizado em instantes.");
      getDashboardData().then((result) => {
        if (result.success && result.data) {
          setPlan(result.data.plan);
          setMaxAudioMinutes(result.data.maxAudioMinutes);
          setIsOwnerLifetimePro(result.data.isOwnerLifetimePro);
          setIsAdmin(result.data.isAdmin);
          setTotalPatients(result.data.totalPatients);
          setTotalEvolutions(result.data.totalEvolutions);
          setPlanUsage(result.data.usage);
        } else setPlan("BASICO");
      });
      router.replace("/dashboard", { scroll: false });
    } else if (checkout === "cancelled") {
      toast.info("Checkout cancelado. Você pode assinar quando quiser.");
    }
  }, [searchParams, router]);

  // Busca unificada: 1 chamada Supabase = plano + admin + stats (sem race-condition de JWT)
  useEffect(() => {
    let mounted = true;
    getDashboardData()
      .then((result) => {
        if (!mounted) return;
        if (result.success && result.data) {
          setPlan(result.data.plan);
          setMaxAudioMinutes(result.data.maxAudioMinutes);
          setIsOwnerLifetimePro(result.data.isOwnerLifetimePro);
          setIsAdmin(result.data.isAdmin);
          setTotalPatients(result.data.totalPatients);
          setTotalEvolutions(result.data.totalEvolutions);
          setPlanUsage(result.data.usage);
        } else {
          console.error("[dashboard] getDashboardData erro:", result.error);
          setPlan("BASICO");
        }
      })
      .catch((err) => {
        console.error("[dashboard] getDashboardData falhou:", err);
        if (mounted) setPlan("BASICO");
      })
      .finally(() => {
        if (mounted) setIsLoadingStats(false);
      });
    return () => { mounted = false; };
  }, []);

  const recordingTipSteps = useMemo(
    () => buildRecordingTipSteps(maxAudioMinutes),
    [maxAudioMinutes],
  );

  const planUsageWarnings = useMemo(() => {
    if (!plan || !planUsage) return [];
    return getPlanUsageWarnings(plan, planUsage);
  }, [plan, planUsage]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      // Rota de logout (expira todos os cookies na resposta) + fallback na Action.
      const result = await performClientLogout();
      if (result.ok) {
        toast.success("Logout realizado com sucesso!");
      } else {
        toast.error("Erro ao fazer logout");
      }
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
      toast.error("Erro inesperado ao fazer logout");
    }
    // Navegação completa: nenhum estado/cookie em memória sobrevive.
    window.location.assign("/login");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8">
        {/* Coluna centralizada no desktop (evita faixa vazia à direita) */}
        <div className="mx-auto w-full max-w-2xl lg:max-w-3xl xl:max-w-6xl 2xl:max-w-7xl">
          <div className="mb-8 min-w-0">
          <Link
            href="/dashboard"
            className="inline-flex max-w-full min-w-0 items-center gap-2.5 mb-1.5 lg:hidden"
          >
            <Image
              src="/logo-light.png"
              alt="AI.Evolui Logo"
              width={258}
              height={168}
              className="block dark:hidden h-10 w-auto shrink-0 object-contain object-left"
              unoptimized
              priority
            />
            <Image
              src="/logo-dark.png"
              alt="AI.Evolui Logo"
              width={264}
              height={183}
              className="hidden dark:block h-10 w-auto shrink-0 object-contain object-left"
              unoptimized
              priority
            />
            <h1 className="min-w-0 text-2xl font-bold leading-tight text-foreground sm:text-3xl">
              {DASHBOARD_HOME_TITLE}
            </h1>
          </Link>
          <h1 className="hidden text-4xl font-bold leading-tight text-foreground lg:block">
            {DASHBOARD_HOME_TITLE}
          </h1>
          <p className="mt-1.5 text-muted-foreground lg:hidden">
            Sistema inteligente para criação de evoluções clínicas
          </p>
          </div>

        {planUsageWarnings.length > 0 ? (
          <PlanUsageNearLimitBanner warnings={planUsageWarnings} />
        ) : null}
        <FeedbackPromptDialog />
        <TeamSetupNudge />

          <div className="flex flex-col gap-6 xl:grid xl:grid-cols-12 xl:items-stretch xl:gap-8">
            {/* Em xl+: coluna esquerda em destaque. Abaixo de xl: mesma ordem vertical de antes. */}
            <div className="flex flex-col gap-6 xl:col-span-5 xl:h-full xl:min-h-0">
              <Card className="flex shrink-0 flex-col hover:shadow-lg transition-shadow bg-card border-border xl:border-primary/30 xl:shadow-lg xl:shadow-primary/10 dark:xl:border-primary/40 xl:min-h-[300px]">
                <CardHeader className="text-center">
                  <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                    <FileText className="w-5 h-5 shrink-0 text-primary" />
                    Nova Evolução
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Crie uma nova evolução clínica usando reconhecimento de voz e IA
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-center px-6 pb-6 pt-2 xl:pb-8">
                  <Link
                    href="/dashboard/new-evolution"
                    className="group flex min-h-[7.5rem] w-full items-center justify-center gap-3 rounded-full bg-primary px-6 py-5 text-primary-foreground shadow-lg ring-4 ring-primary/25 transition hover:bg-primary/90 hover:ring-primary/35 active:scale-[0.99] outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:ring-primary/20 dark:focus-visible:ring-offset-background xl:min-h-[10rem] xl:gap-4 xl:py-8"
                    aria-label="Criar evolução com áudio e IA"
                  >
                    <Mic className="h-6 w-6 shrink-0 xl:h-7 xl:w-7" strokeWidth={2.25} aria-hidden />
                    <span className="text-lg font-semibold tracking-tight xl:text-xl">Criar Evolução</span>
                  </Link>
                </CardContent>
              </Card>

              <Card className="hidden min-h-0 flex-col gap-3 py-5 hover:shadow-lg transition-shadow bg-card border-border xl:flex xl:flex-col">
                <CardHeader className="text-center gap-1.5 px-6 pb-0 pt-0">
                  <CardTitle className="flex items-center justify-center gap-2 text-base font-semibold text-foreground sm:text-lg">
                    <Lightbulb className="h-5 w-5 shrink-0 text-primary" />
                    Dicas para a gravação
                  </CardTitle>
                  <CardDescription className="text-base leading-snug text-muted-foreground">
                    Pequenos hábitos que melhoram a transcrição e o texto da evolução
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-6 pb-5 pt-0">
                  <ul className="space-y-3 text-left text-base leading-relaxed text-muted-foreground">
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span>Prefira local silencioso e microfone próximo, sem ruído de ventilador ou teclado alto.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span>No início, diga o nome do paciente e o contexto (motivo da consulta ou evolução) para orientar a IA.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span>Fale em frases completas; pausas curtas entre tópicos ajudam na organização do texto.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span>Revise sempre o resultado antes de salvar — a IA apoia o registro, mas o critério clínico é seu.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span>
                        A depender do tamanho do seu áudio, a transcrição da IA pode demorar até cerca de 2 minutos para carregar.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span className="font-bold text-foreground">
                        {recordingAudioLimitBulletText(maxAudioMinutes)}
                      </span>
                    </li>
                  </ul>
                  <div
                    className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:items-start"
                    aria-label="Passo a passo para gravações mais longas"
                  >
                    {recordingTipSteps.map((step, index) => {
                      const isLastStep = index === recordingTipSteps.length - 1;
                      return (
                      <figure
                        key={`recording-tip-step-${index}`}
                        className={cn(
                          "flex flex-col gap-2.5",
                          isLastStep && "group/lasttip relative",
                        )}
                        onMouseLeave={
                          isLastStep
                            ? () => setRecordingTipLastImagePinned(false)
                            : undefined
                        }
                      >
                        <div
                          role={isLastStep ? "button" : undefined}
                          tabIndex={isLastStep ? 0 : undefined}
                          aria-pressed={
                            isLastStep ? recordingTipLastImagePinned : undefined
                          }
                          aria-label={
                            isLastStep
                              ? recordingTipLastImagePinned
                                ? "Reduzir imagem do passo 3"
                                : "Ampliar imagem do passo 3 (clique ou passe o rato)"
                              : undefined
                          }
                          onClick={
                            isLastStep
                              ? (e) => {
                                  e.preventDefault();
                                  setRecordingTipLastImagePinned((z) => !z);
                                }
                              : undefined
                          }
                          onKeyDown={
                            isLastStep
                              ? (e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setRecordingTipLastImagePinned((z) => !z);
                                  }
                                }
                              : undefined
                          }
                          className={cn(
                            "relative aspect-[4/3] w-full rounded-xl border border-border bg-muted dark:border-border dark:bg-muted/80",
                            isLastStep &&
                              "transition-transform duration-300 ease-out outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-offset-background",
                            isLastStep &&
                              recordingTipLastImagePinned &&
                              "z-30 scale-[1.38] cursor-zoom-out overflow-visible shadow-2xl ring-2 ring-primary/35 dark:ring-primary/40",
                            isLastStep &&
                              !recordingTipLastImagePinned &&
                              "cursor-zoom-in overflow-hidden hover:z-20 group-hover/lasttip:scale-[1.12] group-hover/lasttip:shadow-lg",
                          )}
                        >
                          <Image
                            src={step.light}
                            alt={step.caption}
                            fill
                            className="object-contain object-top p-1 dark:hidden pointer-events-none"
                            sizes="(min-width: 1280px) 240px, 50vw"
                            unoptimized
                          />
                          <Image
                            src={step.dark}
                            alt={step.caption}
                            fill
                            className="hidden object-contain object-top p-1 dark:block pointer-events-none"
                            sizes="(min-width: 1280px) 240px, 50vw"
                            unoptimized
                          />
                        </div>
                        <figcaption className="text-center text-sm leading-snug text-muted-foreground">
                          {step.caption}
                        </figcaption>
                      </figure>
                    );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-col gap-6 xl:col-span-7">
            <DashboardHubStagger className="flex flex-col gap-6">
          {/* Card Pacientes - Meio */}
          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <Users className="w-5 h-5 shrink-0 text-primary" />
                Pacientes
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Visualize histórico de evoluções dos pacientes
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4 p-3 bg-muted dark:bg-muted/50 rounded-lg">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Pacientes cadastrados:</span>
                  <span className="text-lg font-semibold text-primary">
                    {isLoadingStats ? (
                      <Loader2 className="w-4 h-4 animate-spin inline" />
                    ) : (
                      totalPatients
                    )}
                  </span>
                </div>
              </div>
              <Link href="/dashboard/patients">
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Ver Todos
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 text-foreground">
                <Bot className="h-5 w-5 shrink-0 text-primary" />
                <EsterFeatureTitle variant="feature" />
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                {ESTER_NAV_DESCRIPTION}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/clinical-chat">
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Conversar com a assistente
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Agenda */}
          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <CalendarDays className="h-5 w-5 shrink-0 text-primary" />
                Agenda Profissional
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Visualize dia, semana e mês, feriados nacionais, marcações manuais e por áudio (Profissional+)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/agenda">
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Abrir agenda
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <Zap className="h-5 w-5 shrink-0 text-success" />
                Gestão Inteligente
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Ofereça horários ociosos no marketplace com desconto automático
              </CardDescription>
            </CardHeader>
            <CardContent>
              {canOpenYieldManagement ? (
                <Link href="/dashboard/gestao-inteligente">
                  <Button className="h-auto w-full whitespace-normal bg-clinical px-3 py-2.5 text-center text-sm font-semibold leading-tight text-white hover:bg-clinical/90 hover:text-white">
                    Faça a gestão inteligente da sua agenda
                  </Button>
                </Link>
              ) : (
                <Link href="/dashboard/upgrade?feature=yield-management">
                  <Button variant="outline" className="w-full">
                    Disponível no Premium
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <Wallet className="w-5 h-5 shrink-0 text-primary" />
                Consultório Financeiro
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Catálogo, vendas, sessões consumidas pela agenda/evoluções e livro-caixa
              </CardDescription>
            </CardHeader>
            <CardContent>
              {canOpenOfficeFinance ? (
                <Link href="/dashboard/finances">
                  <Button className="w-full bg-clinical hover:bg-clinical/90">
                    Abrir finanças
                  </Button>
                </Link>
              ) : (
                <Link href="/dashboard/upgrade?feature=office-finance">
                  <Button className="w-full bg-clinical hover:bg-clinical/90">
                    Ver plano Premium
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>

          {/* Gerar documento clínico (IA) */}
          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <FileStack className="h-5 w-5 shrink-0 text-primary" />
                Gerar Documento
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Pedidos de exames, recibos, laudos e outros PDFs com IA — guardados na pasta do paciente
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/generate-document">
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Criar documento
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Estatísticas - Base */}
          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <Activity className="w-5 h-5 shrink-0 text-primary" />
                Estatísticas
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Visualize métricas e relatórios do sistema
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Total de Evoluções</span>
                    <span className="font-semibold text-foreground">
                      {isLoadingStats ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : (
                        totalEvolutions
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Pacientes Cadastrados</span>
                    <span className="font-semibold text-foreground">
                      {isLoadingStats ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : (
                        totalPatients
                      )}
                    </span>
                  </div>
                </div>
                <Link href="/dashboard/stats">
                  <Button className="w-full bg-primary hover:bg-primary/90">
                    Acessar Estatísticas Completas
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Card Meu Perfil */}
          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <User className="w-5 h-5 shrink-0 text-primary" />
                Meu Perfil
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Visualize e edite seus dados cadastrais
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/profile">
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Ver Perfil
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Suporte */}
          <Card className="hover:shadow-lg transition-shadow bg-card border-border">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-foreground">
                <MessageSquareText className="w-5 h-5 shrink-0 text-primary" />
                Suporte & Feedback
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Envie dúvidas, sugestões ou reporte problemas
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/suporte">
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Abrir Suporte
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Plano atual — discreto, no final do hub (mobile-friendly) */}
          <Link
            href="/dashboard/planos"
            className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-border/70 bg-muted/35 px-3 py-2.5 transition-colors hover:bg-muted/55 dark:bg-muted/20 dark:hover:bg-muted/35"
            aria-label="Ver planos e assinatura"
          >
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium",
                plan !== null && plan !== "BASICO"
                  ? "border border-success/35 bg-success/10 text-success"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {plan === null ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : plan === "BASICO" ? (
                <Check className="h-3.5 w-3.5" aria-hidden />
              ) : plan === "PROFISSIONAL" ? (
                <Zap className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Crown className="h-3.5 w-3.5" aria-hidden />
              )}
              {plan === null ? "…" : planDisplayName(plan)}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {isOwnerLifetimePro
                ? "PREMIUM vitalício (dono)"
                : plan !== null && plan !== "BASICO"
                  ? "Plano ativo"
                  : "Ver planos e assinar"}
            </span>
            <span className="shrink-0 text-xs font-semibold text-primary group-hover:underline">
              Planos →
            </span>
          </Link>

          {/* Card Admin - Apenas para administradores */}
          {isAdmin && (
            <Card className="border-success/35 bg-gradient-to-r from-success/10 to-muted transition-shadow hover:shadow-[var(--shadow-elevation-2)] dark:border-success/35 dark:from-success/20 dark:to-card">
              <CardHeader className="text-center">
                <CardTitle className="flex items-center justify-center gap-2 text-success">
                  <Shield className="w-5 h-5" />
                  Painel Administrativo
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  Gerencie usuários e configurações do sistema
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link href="/admin">
                  <Button className="w-full bg-success hover:bg-success/90">
                    Acessar Painel Admin
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

            </DashboardHubStagger>

          {/* Botão Sair */}
          <div className="pt-4 border-t border-border">
            <Button
              onClick={handleLogout}
              disabled={isLoggingOut}
              variant="outline"
              className="w-full border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive hover:border-destructive"
            >
              {isLoggingOut ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saindo...
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4 mr-2" />
                  Sair
                </>
              )}
            </Button>
          </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
