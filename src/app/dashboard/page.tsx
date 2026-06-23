"use client";

import { useState, useEffect, useRef, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Users, Mic, Activity, LogOut, Loader2, Shield, User, MessageSquareText, FileStack, CalendarDays, Lightbulb, Check, Zap, Crown, Wallet, Bot } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { releaseAccessSessionClient } from "@/lib/access-session-client";
import { getDashboardData } from "@/app/actions/billing";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { buildRecordingTipSteps, recordingAudioLimitBulletText } from "@/lib/recording-tip-steps";
import { PlanUsageNearLimitBanner } from "@/components/dashboard/PlanUsageNearLimitBanner";
import { getPlanUsageWarnings, type PlanUsageMetrics } from "@/lib/plan-usage-banner";

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const checkoutToastShown = useRef(false);

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [totalPatients, setTotalPatients] = useState(0);
  const [totalEvolutions, setTotalEvolutions] = useState(0);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [plan, setPlan] = useState<"FREE" | "STARTER" | "PRO" | null>(null);
  /** Minutos por gravação (servidor); default FREE até carregar. */
  const [maxAudioMinutes, setMaxAudioMinutes] = useState(0.5);
  const [planUsage, setPlanUsage] = useState<PlanUsageMetrics | null>(null);
  const [isOwnerLifetimePro, setIsOwnerLifetimePro] = useState(false);
  /** Última imagem das dicas: zoom por clique até novo clique ou sair da área da figura. */
  const [recordingTipLastImagePinned, setRecordingTipLastImagePinned] =
    useState(false);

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
        } else setPlan("FREE");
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
          setPlan("FREE");
        }
      })
      .catch((err) => {
        console.error("[dashboard] getDashboardData falhou:", err);
        if (mounted) setPlan("FREE");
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
    setIsLoggingOut(true);
    try {
      await releaseAccessSessionClient();
      const result = await logoutAction();
      if (result.success) {
        toast.success("Logout realizado com sucesso!");
        router.push("/login");
      } else {
        toast.error(result.error || "Erro ao fazer logout");
      }
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
      toast.error("Erro inesperado ao fazer logout");
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8">
        {/* Coluna centralizada no desktop (evita faixa vazia à direita) */}
        <div className="mx-auto w-full max-w-2xl lg:max-w-3xl xl:max-w-6xl 2xl:max-w-7xl">
          <div className="mb-8">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2.5 mb-1.5"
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
            <h1 className="text-4xl font-bold leading-tight text-slate-900 dark:text-slate-100">
              AI.Evolui Dashboard
            </h1>
          </Link>
          <p className="text-slate-600 dark:text-slate-400">
            Sistema inteligente para criação de evoluções clínicas
          </p>
          </div>

        {planUsageWarnings.length > 0 ? (
          <PlanUsageNearLimitBanner warnings={planUsageWarnings} />
        ) : null}

        {/* Plano atual + link para planos */}
        <div className="mb-6">
          <Link href="/dashboard/planos" className="group block">
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium",
                      plan === "PRO" || plan === "STARTER"
                        ? "border border-green-600/40 bg-green-100 text-green-900 dark:border-green-500/35 dark:bg-green-500/20 dark:text-green-300"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400"
                    )}
                  >
                    {plan === null ? (
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                    ) : plan === "FREE" ? (
                      <Check className="h-4 w-4 shrink-0" aria-hidden />
                    ) : plan === "STARTER" ? (
                      <Zap className="h-4 w-4 shrink-0" aria-hidden />
                    ) : (
                      <Crown className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    {plan === null ? null : plan}
                  </div>
                  <span className="text-sm text-slate-600 dark:text-slate-400">
                    {isOwnerLifetimePro
                      ? "Plano PRO vitalício (dono)"
                      : plan === "PRO" || plan === "STARTER"
                        ? "Plano ativo"
                        : "Ver planos e assinar"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-500/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 text-sm font-semibold group-hover:bg-blue-500/25 dark:group-hover:bg-blue-500/30 transition-colors">
                  Ver planos →
                </span>
              </CardContent>
            </Card>
          </Link>
        </div>

          <div className="flex flex-col gap-6 xl:grid xl:grid-cols-12 xl:items-stretch xl:gap-8">
            {/* Em xl+: coluna esquerda em destaque. Abaixo de xl: mesma ordem vertical de antes. */}
            <div className="flex flex-col gap-6 xl:col-span-5 xl:h-full xl:min-h-0">
              <Card className="flex shrink-0 flex-col hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 xl:border-blue-200/90 xl:shadow-lg xl:shadow-blue-500/10 dark:xl:border-blue-700/40 dark:xl:shadow-blue-950/20 xl:min-h-[300px]">
                <CardHeader className="text-center">
                  <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                    <FileText className="w-5 h-5" />
                    Nova Evolução
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Crie uma nova evolução clínica usando reconhecimento de voz e IA
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-center px-6 pb-6 pt-2 xl:pb-8">
                  <Link
                    href="/dashboard/new-evolution"
                    className="group flex min-h-[7.5rem] w-full items-center justify-center gap-3 rounded-full bg-blue-600 px-6 py-5 text-white shadow-lg ring-4 ring-blue-500/25 transition hover:bg-blue-700 hover:ring-blue-400/35 active:scale-[0.99] outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:ring-blue-400/20 dark:focus-visible:ring-offset-slate-900 xl:min-h-[10rem] xl:gap-4 xl:py-8"
                    aria-label="Criar evolução com áudio e IA"
                  >
                    <Mic className="h-6 w-6 shrink-0 xl:h-7 xl:w-7" strokeWidth={2.25} aria-hidden />
                    <span className="text-lg font-semibold tracking-tight xl:text-xl">Criar Evolução</span>
                  </Link>
                </CardContent>
              </Card>

              <Card className="hidden min-h-0 flex-col gap-3 py-5 hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 xl:flex xl:flex-col">
                <CardHeader className="text-center gap-1.5 px-6 pb-0 pt-0">
                  <CardTitle className="flex items-center justify-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100 sm:text-lg">
                    <Lightbulb className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    Dicas para a gravação
                  </CardTitle>
                  <CardDescription className="text-base leading-snug text-slate-600 dark:text-slate-400">
                    Pequenos hábitos que melhoram a transcrição e o texto da evolução
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-6 pb-5 pt-0">
                  <ul className="space-y-3 text-left text-base leading-relaxed text-slate-600 dark:text-slate-400">
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" aria-hidden />
                      <span>Prefira local silencioso e microfone próximo, sem ruído de ventilador ou teclado alto.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" aria-hidden />
                      <span>No início, diga o nome do paciente e o contexto (motivo da consulta ou evolução) para orientar a IA.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" aria-hidden />
                      <span>Fale em frases completas; pausas curtas entre tópicos ajudam na organização do texto.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" aria-hidden />
                      <span>Revise sempre o resultado antes de salvar — a IA apoia o registro, mas o critério clínico é seu.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" aria-hidden />
                      <span>
                        A depender do tamanho do seu áudio, a transcrição da IA pode demorar até cerca de 2 minutos para carregar.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" aria-hidden />
                      <span className="font-bold text-slate-800 dark:text-slate-100">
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
                            "relative aspect-[4/3] w-full rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80",
                            isLastStep &&
                              "transition-transform duration-300 ease-out outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900",
                            isLastStep &&
                              recordingTipLastImagePinned &&
                              "z-30 scale-[1.38] cursor-zoom-out overflow-visible shadow-2xl ring-2 ring-blue-500/35 dark:ring-blue-400/40",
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
                        <figcaption className="text-center text-sm leading-snug text-slate-600 dark:text-slate-400">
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
          {/* Card Pacientes - Meio */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <Users className="w-5 h-5" />
                Pacientes
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Visualize histórico de evoluções dos pacientes
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4 p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-600 dark:text-slate-400">Pacientes cadastrados:</span>
                  <span className="text-lg font-semibold text-blue-400">
                    {isLoadingStats ? (
                      <Loader2 className="w-4 h-4 animate-spin inline" />
                    ) : (
                      totalPatients
                    )}
                  </span>
                </div>
              </div>
              <Link href="/dashboard/patients">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Ver Todos
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <Bot className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Chat clínico
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Converse com IA sobre cada paciente usando evoluções, resumo e exames da pasta
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/clinical-chat">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Abrir chat
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Agenda */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <CalendarDays className="w-5 h-5 text-blue-500" />
                Agenda semanal
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Visualize sua semana, feriados nacionais, marcações manuais e por áudio/foto (Starter+)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/agenda">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Abrir agenda
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Consultório financeiro
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Catálogo, vendas, sessões consumidas pela agenda/evoluções e livro-caixa
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/finances">
                <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
                  Abrir finanças
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Gerar documento clínico (IA) */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <FileStack className="w-5 h-5 text-blue-500" />
                Gerar documento
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Pedidos de exames, recibos, laudos e outros PDFs com IA — guardados na pasta do paciente
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/generate-document">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Criar documento
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Estatísticas - Base */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <Activity className="w-5 h-5" />
                Estatísticas
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Visualize métricas e relatórios do sistema
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-600 dark:text-slate-400">Total de Evoluções</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {isLoadingStats ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : (
                        totalEvolutions
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-600 dark:text-slate-400">Pacientes Cadastrados</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {isLoadingStats ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : (
                        totalPatients
                      )}
                    </span>
                  </div>
                </div>
                <Link href="/dashboard/stats">
                  <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                    Acessar Estatísticas Completas
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Card Meu Perfil */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <User className="w-5 h-5" />
                Meu Perfil
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Visualize e edite seus dados cadastrais
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/profile">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Ver Perfil
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Suporte */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <MessageSquareText className="w-5 h-5" />
                Suporte & Feedback
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Envie dúvidas, sugestões ou reporte problemas
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/suporte">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Abrir Suporte
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Admin - Apenas para administradores */}
          {isAdmin && (
            <Card className="border-green-600/35 hover:shadow-lg transition-shadow bg-gradient-to-r from-green-100 to-slate-100 dark:from-green-900/45 dark:to-slate-900 dark:border-green-500/35">
              <CardHeader className="text-center">
                <CardTitle className="flex items-center justify-center gap-2 text-green-800 dark:text-green-300">
                  <Shield className="w-5 h-5" />
                  Painel Administrativo
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Gerencie usuários e configurações do sistema
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link href="/admin">
                  <Button className="w-full bg-green-600 hover:bg-green-700 text-white">
                    Acessar Painel Admin
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* Botão Sair */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button
              onClick={handleLogout}
              disabled={isLoggingOut}
              variant="outline"
              className="w-full border-red-500/50 text-red-400 hover:bg-red-500/10 hover:text-red-300 hover:border-red-500"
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
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
