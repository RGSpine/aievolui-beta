"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Users, Plus, Activity, LogOut, Loader2, Shield, User } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { getCurrentAdmin } from "@/app/actions/admin";
import { getMyStats, type UserStats } from "@/app/actions/patient";
import { toast } from "sonner";

export default function DashboardPage() {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);

  // Verificar se o usuário é admin e carregar estatísticas
  useEffect(() => {
    const loadData = async () => {
      try {
        // Carregar em paralelo
        const [adminResult, statsResult] = await Promise.all([
          getCurrentAdmin(),
          getMyStats(),
        ]);
        
        if (adminResult.success && adminResult.isAdmin) {
          setIsAdmin(true);
        }
        
        if (statsResult.success && statsResult.stats) {
          setStats(statsResult.stats);
        }
      } catch (error) {
        console.error("Erro ao carregar dados:", error);
      } finally {
        setIsLoadingStats(false);
      }
    };
    loadData();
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
          <h1 className="text-4xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            AI.Evolui Dashboard
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            Sistema inteligente para criação de evoluções clínicas
          </p>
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
                      stats?.totalPatients ?? 0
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
                        stats?.totalEvolutions ?? 0
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-600 dark:text-slate-400">Pacientes Cadastrados</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {isLoadingStats ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : (
                        stats?.totalPatients ?? 0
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
