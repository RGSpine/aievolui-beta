"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Users, Plus, Activity, LogOut, Loader2, Shield, User, Sparkles, MessageSquareText, FileStack } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { getDashboardData } from "@/app/actions/billing";
import { toast } from "sonner";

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
  const [isOwnerLifetimePro, setIsOwnerLifetimePro] = useState(false);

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
          setIsOwnerLifetimePro(result.data.isOwnerLifetimePro);
          setIsAdmin(result.data.isAdmin);
          setTotalPatients(result.data.totalPatients);
          setTotalEvolutions(result.data.totalEvolutions);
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
          setIsOwnerLifetimePro(result.data.isOwnerLifetimePro);
          setIsAdmin(result.data.isAdmin);
          setTotalPatients(result.data.totalPatients);
          setTotalEvolutions(result.data.totalEvolutions);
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

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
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

        {/* Plano atual + link para planos */}
        <div className="mb-6 max-w-2xl">
          <Link href="/dashboard/planos" className="group block">
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium ${
                      plan === "PRO"
                        ? "bg-violet-500/20 text-violet-400 dark:text-violet-300"
                        : plan === "STARTER"
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    {plan === null ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      plan
                    )}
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

        <div className="flex flex-col gap-6 max-w-2xl">
          {/* Card Nova Evolução - Destaque no Topo */}
          <Card className="hover:shadow-lg transition-shadow bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2 text-slate-900 dark:text-slate-100">
                <FileText className="w-5 h-5" />
                Nova Evolução
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Crie uma nova evolução clínica usando reconhecimento de voz e IA
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/new-evolution">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white h-16 text-lg font-semibold shadow-lg hover:shadow-xl transition-all">
                  <Plus className="w-5 h-5 mr-2" />
                  Criar Evolução
                </Button>
              </Link>
            </CardContent>
          </Card>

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
            <Card className="hover:shadow-lg transition-shadow bg-gradient-to-r from-purple-100 to-slate-100 dark:from-purple-900/50 dark:to-slate-900 border-purple-300 dark:border-purple-500/30">
              <CardHeader className="text-center">
                <CardTitle className="flex items-center justify-center gap-2 text-purple-700 dark:text-purple-300">
                  <Shield className="w-5 h-5" />
                  Painel Administrativo
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Gerencie usuários e configurações do sistema
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link href="/admin">
                  <Button className="w-full bg-purple-600 hover:bg-purple-700 text-white">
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
