"use client";

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { 
  ArrowLeft, 
  Loader2, 
  Download, 
  TrendingUp, 
  Calendar, 
  Target, 
  Award,
  Flame,
  Users,
  FileText,
  BarChart3,
  Trophy,
  Settings2,
  X,
  Check,
  Clock,
  AlertTriangle,
  Plus,
  Pencil,
  Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { 
  getDetailedStats, 
  getClinicalStats,
  type DetailedStats,
  type AchievementData,
  type TagCount
} from "@/app/actions/stats";
import { ClinicalInsights } from "@/components/dashboard/ClinicalInsights";
import { ShareButton } from "@/components/ui/ShareButton";
import {
  getGoals,
  setGoal,
  deleteGoalByType,
  type GoalWithProgress
} from "@/app/actions/goals";
import { getCurrentPlan } from "@/app/actions/billing";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTheme } from "next-themes";

type ChartView = 'daily' | 'weekly' | 'monthly';

const ATENDIMENTOS_CHART_HEIGHT = 320;
const ATENDIMENTOS_CHART_MIN_W = 280;

export default function StatsPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState<DetailedStats | null>(null);
  const [chartView, setChartView] = useState<ChartView>('daily');
  const [isExporting, setIsExporting] = useState(false);
  
  // Estados para Clinical Insights
  const [clinicalStats, setClinicalStats] = useState<{
    topTags: TagCount[];
    totalTags: number;
    mostFrequentTag: string | null;
  } | null>(null);
  
  // Estados para metas de volume (suporta múltiplas metas)
  const [goals, setGoalsState] = useState<GoalWithProgress[]>([]);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editingGoalType, setEditingGoalType] = useState<string | null>(null); // null = nova meta, "WEEKLY" ou "MONTHLY" = editando
  const [goalTarget, setGoalTarget] = useState<string>("");
  const [goalType, setGoalType] = useState<string>("MONTHLY");
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [shownAlerts, setShownAlerts] = useState<Set<string>>(new Set());
  const [userPlan, setUserPlan] = useState<string>("FREE");
  const isStarterPlus = userPlan === "STARTER" || userPlan === "PRO";
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const attendanceChartWrapRef = useRef<HTMLDivElement>(null);
  const [attendanceChartW, setAttendanceChartW] = useState(0);

  useLayoutEffect(() => {
    if (!stats) {
      setAttendanceChartW(0);
      return;
    }
    const el = attendanceChartWrapRef.current;
    if (!el) return;
    const apply = (w: number) => {
      setAttendanceChartW(
        Math.max(ATENDIMENTOS_CHART_MIN_W, Math.floor(w))
      );
    };
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      apply(cr?.width ?? 0);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [stats, chartView]);

  // Cores adaptáveis para gráficos (recharts usa valores inline, não suporta classes CSS)
  const chartColors = {
    grid: isDark ? "#334155" : "#e2e8f0",
    axisStroke: isDark ? "#64748b" : "#94a3b8",
    tickFill: isDark ? "#94a3b8" : "#475569",
    tickLine: isDark ? "#475569" : "#cbd5e1",
    tooltipBg: isDark ? "#1e293b" : "#ffffff",
    tooltipBorder: isDark ? "#334155" : "#e2e8f0",
    tooltipText: isDark ? "#f1f5f9" : "#1e293b",
    tooltipLabel: isDark ? "#94a3b8" : "#64748b",
  };

  // Carregar dados
  useEffect(() => {
    const loadData = async () => {
      try {
        // Carregar estatísticas, metas e clinical stats em paralelo
        const [statsResult, goalsResult, clinicalResult, planResult] = await Promise.all([
          getDetailedStats(),
          getGoals(),
          getClinicalStats(),
          getCurrentPlan()
        ]);
        if (planResult.success && planResult.plan) {
          setUserPlan(planResult.plan);
        }
        
        if (!statsResult.success || !statsResult.stats) {
          toast.error(statsResult.error || "Erro ao carregar estatísticas");
          return;
        }

        setStats(statsResult.stats);
        
        // Carregar Clinical Stats
        if (clinicalResult.success && clinicalResult.data) {
          setClinicalStats(clinicalResult.data);
        }
        
        // Carregar metas
        if (goalsResult.success && goalsResult.goals) {
          setGoalsState(goalsResult.goals);
          
          // Mostrar alertas de marcos e prazos
          goalsResult.goals.forEach(g => {
            const alertKey = `${g.goal.type}-${g.progressPercent}`;
            
            // Alerta de marco
            if (g.milestoneAlert && !shownAlerts.has(alertKey)) {
              if (g.milestoneAlert.milestone === 100) {
                toast.success(g.milestoneAlert.message, { 
                  icon: "🏆",
                  duration: 5000
                });
              } else {
                toast.info(g.milestoneAlert.message, { duration: 4000 });
              }
              setShownAlerts(prev => new Set(prev).add(alertKey));
            }
            
            // Alerta de prazo
            const deadlineKey = `deadline-${g.goal.type}-${g.daysRemaining}`;
            if (g.deadlineAlert && !shownAlerts.has(deadlineKey)) {
              if (g.deadlineAlert.urgency === "critical") {
                toast.warning(g.deadlineAlert.message, { 
                  icon: "⚠️",
                  duration: 5000
                });
              } else if (g.deadlineAlert.urgency === "expired") {
                toast.error(g.deadlineAlert.message, { duration: 5000 });
              } else {
                toast.info(g.deadlineAlert.message, { duration: 4000 });
              }
              setShownAlerts(prev => new Set(prev).add(deadlineKey));
            }
          });
        }
      } catch (error) {
        console.error("Erro ao carregar dados:", error);
        toast.error("Erro ao carregar estatísticas");
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, []);

  // Abrir modal para adicionar nova meta
  const openAddGoalModal = () => {
    // Verificar quais tipos já existem
    const existingTypes = goals.map(g => g.goal.type);
    
    if (existingTypes.length >= 2) {
      toast.info("Você já possui metas semanal e mensal definidas. Edite uma delas.");
      return;
    }
    
    // Selecionar automaticamente o tipo que ainda não existe
    if (!existingTypes.includes("WEEKLY")) {
      setGoalType("WEEKLY");
    } else if (!existingTypes.includes("MONTHLY")) {
      setGoalType("MONTHLY");
    }
    
    setEditingGoalType(null);
    setGoalTarget("");
    setShowGoalModal(true);
  };

  // Abrir modal para editar meta existente
  const openEditGoalModal = (goal: GoalWithProgress) => {
    setEditingGoalType(goal.goal.type);
    setGoalType(goal.goal.type);
    setGoalTarget(goal.goal.target.toString());
    setShowGoalModal(true);
  };

  // Função para salvar meta
  const handleSaveGoal = async () => {
    const target = parseInt(goalTarget);
    if (isNaN(target) || target < 1 || target > 9999) {
      toast.error("Meta deve ser um número entre 1 e 9999");
      return;
    }
    
    setIsSavingGoal(true);
    try {
      const result = await setGoal(target, goalType);
      if (result.success && result.goal) {
        // Recarregar todas as metas
        const goalsResult = await getGoals();
        if (goalsResult.success && goalsResult.goals) {
          setGoalsState(goalsResult.goals);
        }
        toast.success("Meta salva com sucesso!");
        setShowGoalModal(false);
      } else {
        toast.error(result.error || "Erro ao salvar meta");
      }
    } catch (error) {
      toast.error("Erro ao salvar meta");
    } finally {
      setIsSavingGoal(false);
    }
  };

  // Função para remover meta por tipo
  const handleDeleteGoal = async (type: string) => {
    setIsSavingGoal(true);
    try {
      const result = await deleteGoalByType(type);
      if (result.success) {
        setGoalsState(prev => prev.filter(g => g.goal.type !== type));
        toast.success("Meta removida");
        setShowGoalModal(false);
      } else {
        toast.error(result.error || "Erro ao remover meta");
      }
    } catch (error) {
      toast.error("Erro ao remover meta");
    } finally {
      setIsSavingGoal(false);
    }
  };

  // Verificar se pode adicionar nova meta
  const canAddNewGoal = goals.length < 2;
  
  // Obter tipos disponíveis para nova meta
  const getAvailableTypes = () => {
    const existingTypes = goals.map(g => g.goal.type);
    const types = [];
    if (!existingTypes.includes("WEEKLY")) types.push("WEEKLY");
    if (!existingTypes.includes("MONTHLY")) types.push("MONTHLY");
    return types;
  };

  const getChartData = () => {
    if (!stats) return [];
    
    switch (chartView) {
      case 'daily':
        return stats.dailyData.map(d => ({
          label: d.date.split('-').slice(1).join('/'),
          value: d.count,
        }));
      case 'weekly':
        return stats.weeklyData.map(d => ({
          label: d.week,
          value: d.count,
        }));
      case 'monthly':
        return stats.monthlyData.map(d => ({
          label: d.month,
          value: d.count,
        }));
    }
  };

  const exportToPDF = async () => {
    if (!stats) return;
    
    setIsExporting(true);
    
    try {
      // Subpath ES evita jspdf.node + fflate/Worker no bundle (Turbopack)
      const { default: jsPDF } = await import("jspdf/dist/jspdf.es.min.js");
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      let y = 20;
      
      // Título
      doc.setFontSize(24);
      doc.setTextColor(30, 64, 175);
      doc.text("AI.Evolui - Minhas Estatísticas", pageWidth / 2, y, { align: 'center' });
      y += 15;
      
      // Data
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text(`Gerado em: ${new Date().toLocaleDateString('pt-BR')}`, pageWidth / 2, y, { align: 'center' });
      y += 20;
      
      // Resumo Geral
      doc.setFontSize(16);
      doc.setTextColor(0, 0, 0);
      doc.text("Resumo Geral", 20, y);
      y += 10;
      
      doc.setFontSize(12);
      doc.text(`Total de Atendimentos: ${stats.totalEvolutions}`, 25, y);
      y += 7;
      doc.text(`Total de Pacientes: ${stats.totalPatients}`, 25, y);
      y += 7;
      doc.text(`Dias na Plataforma: ${stats.daysSinceRegistration}`, 25, y);
      y += 7;
      doc.text(`Primeiro Atendimento: ${stats.firstEvolutionDate || 'Nenhum'}`, 25, y);
      y += 15;
      
      // Por Período
      doc.setFontSize(16);
      doc.text("Atendimentos por Período", 20, y);
      y += 10;
      
      doc.setFontSize(12);
      doc.text(`Última Semana: ${stats.periodStats.lastWeek}`, 25, y);
      y += 7;
      doc.text(`Último Mês: ${stats.periodStats.lastMonth}`, 25, y);
      y += 7;
      doc.text(`Último Trimestre: ${stats.periodStats.lastQuarter}`, 25, y);
      y += 7;
      doc.text(`Último Semestre: ${stats.periodStats.lastSemester}`, 25, y);
      y += 7;
      doc.text(`Último Ano: ${stats.periodStats.lastYear}`, 25, y);
      y += 15;
      
      // Médias
      doc.setFontSize(16);
      doc.text("Médias", 20, y);
      y += 10;
      
      doc.setFontSize(12);
      doc.text(`Média Diária: ${stats.averages.perDay.toFixed(2)} atendimentos/dia`, 25, y);
      y += 7;
      doc.text(`Média Semanal: ${stats.averages.perWeek.toFixed(2)} atendimentos/semana`, 25, y);
      y += 7;
      doc.text(`Média Mensal: ${stats.averages.perMonth.toFixed(2)} atendimentos/mês`, 25, y);
      y += 15;
      
      // Streaks
      doc.setFontSize(16);
      doc.text("Sequências (Streaks)", 20, y);
      y += 10;
      
      doc.setFontSize(12);
      doc.text(`Sequência Atual: ${stats.streaks.currentStreak} dias`, 25, y);
      y += 7;
      doc.text(`Maior Sequência: ${stats.streaks.longestStreak} dias`, 25, y);
      y += 15;
      
      // Conquistas
      doc.setFontSize(16);
      doc.text("Conquistas Desbloqueadas", 20, y);
      y += 10;
      
      doc.setFontSize(12);
      const unlockedAchievements = stats.achievements.filter(a => a.unlocked);
      unlockedAchievements.forEach(a => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.text(`${a.icon} ${a.title} - ${a.description}`, 25, y);
        y += 7;
      });
      
      // Rodapé
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text("Gerado por AI.Evolui", pageWidth / 2, 285, { align: 'center' });
      
      // Salvar
      const fileName = `estatisticas-aievolui-${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(fileName);
      
      toast.success("PDF exportado com sucesso!");
    } catch (error) {
      console.error("Erro ao exportar PDF:", error);
      toast.error("Erro ao exportar PDF");
    } finally {
      setIsExporting(false);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-600 dark:text-slate-400">Carregando estatísticas...</p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-600 dark:text-slate-400 mb-4">Não foi possível carregar as estatísticas</p>
          <Button onClick={() => router.back()}>Voltar ao Dashboard</Button>
        </div>
      </div>
    );
  }

  const unlockedCount = stats.achievements.filter(a => a.unlocked).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>
          
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-3">
                <BarChart3 className="h-8 w-8 text-blue-500" />
                Minhas Estatísticas
              </h1>
              <p className="text-slate-600 dark:text-slate-400">
                Acompanhe seu desempenho e conquistas
              </p>
            </div>
          </div>
        </div>

        {/* Cards de Destaque */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {/* Total Atendimentos */}
          <Card className="bg-gradient-to-br from-blue-500/20 to-blue-600/10 border-blue-500/30">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-600 dark:text-blue-300">Total de Atendimentos</p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-white">{stats.totalEvolutions}</p>
                </div>
                <FileText className="h-8 w-8 text-blue-400" />
              </div>
            </CardContent>
          </Card>

          {/* Total Pacientes */}
          <Card className="bg-gradient-to-br from-green-500/20 to-green-600/10 border-green-500/30">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-600 dark:text-green-300">Total de Pacientes</p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-white">{stats.totalPatients}</p>
                </div>
                <Users className="h-8 w-8 text-green-400" />
              </div>
            </CardContent>
          </Card>

          {/* Streak Atual */}
          <Card className="bg-gradient-to-br from-orange-500/20 to-orange-600/10 border-orange-500/30">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-orange-600 dark:text-orange-300">Sequência Atual</p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-white">{stats.streaks.currentStreak} dias</p>
                </div>
                <Flame className="h-8 w-8 text-orange-400" />
              </div>
            </CardContent>
          </Card>

          {/* Conquistas */}
          <Card className="bg-gradient-to-br from-purple-500/20 to-purple-600/10 border-purple-500/30">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-purple-600 dark:text-purple-300">Conquistas</p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-white">{unlockedCount}/{stats.achievements.length}</p>
                </div>
                <Trophy className="h-8 w-8 text-purple-400" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Card de Metas de Volume (STARTER+) */}
        {!isStarterPlus ? (
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8 opacity-60">
            <CardContent className="py-10 text-center">
              <Target className="h-10 w-10 mx-auto text-slate-400 mb-3" />
              <p className="text-slate-500 dark:text-slate-400 font-medium mb-1">Metas de Volume</p>
              <p className="text-slate-400 dark:text-slate-500 text-sm">Disponível a partir do plano Starter.</p>
            </CardContent>
          </Card>
        ) : (
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Target className="h-5 w-5 text-cyan-500" />
                Metas de Volume
              </CardTitle>
              {canAddNewGoal && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={openAddGoalModal}
                  className="border-cyan-500/50 text-cyan-400 hover:bg-cyan-500/10"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Adicionar Meta
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {goals.length > 0 ? (
              <div className="space-y-6">
                {goals.map((g) => (
                  <div key={g.goal.id} className="p-4 bg-slate-100 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700">
                    {/* Header da meta */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          g.goal.type === "WEEKLY" 
                            ? "bg-blue-500/20 text-blue-400" 
                            : "bg-purple-500/20 text-purple-400"
                        }`}>
                          {g.goal.type === "WEEKLY" ? "Semanal" : "Mensal"}
                        </span>
                        {g.deadlineAlert && (
                          <span className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                            g.deadlineAlert.urgency === "critical" 
                              ? "bg-red-500/20 text-red-400"
                              : g.deadlineAlert.urgency === "expired"
                                ? "bg-red-600/30 text-red-300"
                                : "bg-yellow-500/20 text-yellow-400"
                          }`}>
                            <Clock className="h-3 w-3" />
                            {g.daysRemaining} dias
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditGoalModal(g)}
                          className="p-1.5 rounded hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white transition-colors"
                          title="Editar meta"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteGoal(g.goal.type)}
                          className="p-1.5 rounded hover:bg-red-500/20 text-slate-600 dark:text-slate-400 hover:text-red-400 transition-colors"
                          title="Remover meta"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progresso */}
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-slate-600 dark:text-slate-300 text-sm">Progresso</span>
                      <span className="text-lg font-semibold text-slate-900 dark:text-white">
                        {g.currentProgress} / {g.goal.target}
                      </span>
                    </div>
                    
                    {/* Barra de progresso */}
                    <div className="relative mb-3">
                      <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-500 ${
                            g.progressPercent >= 100 
                              ? "bg-gradient-to-r from-green-500 to-emerald-400" 
                              : g.progressPercent >= 75 
                                ? "bg-gradient-to-r from-cyan-500 to-blue-500"
                                : g.progressPercent >= 50
                                  ? "bg-gradient-to-r from-yellow-500 to-orange-500"
                                  : "bg-gradient-to-r from-slate-500 to-slate-400"
                          }`}
                          style={{ width: `${g.progressPercent}%` }}
                        />
                      </div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-xs font-bold text-slate-900 dark:text-white drop-shadow-lg">
                          {g.progressPercent}%
                        </span>
                      </div>
                    </div>

                    {/* Mensagem de status */}
                    <div className="text-sm">
                      {g.progressPercent >= 100 ? (
                        <p className="text-green-400 font-medium flex items-center gap-2">
                          <Trophy className="h-4 w-4" />
                          Meta atingida!
                        </p>
                      ) : g.progressPercent >= 80 ? (
                        <p className="text-cyan-400">Quase la! Faltam {g.goal.target - g.currentProgress} atendimentos.</p>
                      ) : g.progressPercent >= 50 ? (
                        <p className="text-yellow-400">Bom progresso! Metade do caminho.</p>
                      ) : g.progressPercent >= 20 ? (
                        <p className="text-slate-600 dark:text-slate-400">Continue assim!</p>
                      ) : (
                        <p className="text-slate-500">Vamos comecar!</p>
                      )}
                    </div>
                  </div>
                ))}

                {/* Botao para adicionar mais uma meta se so tiver 1 */}
                {goals.length === 1 && (
                  <button
                    onClick={openAddGoalModal}
                    className="w-full p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-400 hover:border-cyan-500/50 hover:text-cyan-400 transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus className="h-5 w-5" />
                    Adicionar meta {goals[0].goal.type === "WEEKLY" ? "mensal" : "semanal"}
                  </button>
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <Target className="h-12 w-12 mx-auto text-slate-600 mb-4" />
                <p className="text-slate-600 dark:text-slate-400 mb-4">
                  Defina metas de atendimentos para acompanhar seu progresso
                </p>
                <Button
                  onClick={openAddGoalModal}
                  className="bg-cyan-600 hover:bg-cyan-700"
                >
                  Definir Minha Meta
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        )}

        {/* Modal de Configuracao de Meta */}
        {showGoalModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-6 w-full max-w-md">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Target className="h-5 w-5 text-cyan-500" />
                  {editingGoalType ? "Editar Meta" : "Nova Meta"}
                </h3>
                <button 
                  onClick={() => setShowGoalModal(false)}
                  className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Tipo de Meta - So mostra opcoes disponiveis */}
                <div>
                  <label className="text-sm text-slate-600 dark:text-slate-400 mb-2 block">Tipo de Meta</label>
                  <div className="flex gap-2">
                    {(editingGoalType === "WEEKLY" || getAvailableTypes().includes("WEEKLY")) && (
                      <button
                        onClick={() => !editingGoalType && setGoalType("WEEKLY")}
                        disabled={!!editingGoalType}
                        className={`flex-1 py-2 px-4 rounded-lg border transition-all ${
                          goalType === "WEEKLY"
                            ? "bg-cyan-500/20 border-cyan-500 text-cyan-400"
                            : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600"
                        } ${editingGoalType ? "cursor-not-allowed opacity-60" : ""}`}
                      >
                        Semanal
                      </button>
                    )}
                    {(editingGoalType === "MONTHLY" || getAvailableTypes().includes("MONTHLY")) && (
                      <button
                        onClick={() => !editingGoalType && setGoalType("MONTHLY")}
                        disabled={!!editingGoalType}
                        className={`flex-1 py-2 px-4 rounded-lg border transition-all ${
                          goalType === "MONTHLY"
                            ? "bg-cyan-500/20 border-cyan-500 text-cyan-400"
                            : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600"
                        } ${editingGoalType ? "cursor-not-allowed opacity-60" : ""}`}
                      >
                        Mensal
                      </button>
                    )}
                  </div>
                  {editingGoalType && (
                    <p className="text-xs text-slate-500 mt-1">
                      O tipo da meta nao pode ser alterado. Para mudar, remova e crie uma nova.
                    </p>
                  )}
                </div>

                {/* Valor da Meta */}
                <div>
                  <label className="text-sm text-slate-600 dark:text-slate-400 mb-2 block">
                    Quantidade de Atendimentos
                  </label>
                  <input
                    type="number"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    placeholder="Ex: 50"
                    min="1"
                    max="9999"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-3 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Quantos atendimentos voce deseja realizar {goalType === "WEEKLY" ? "nesta semana" : "neste mes"}?
                  </p>
                </div>

                {/* Botoes */}
                <div className="flex gap-3 pt-4">
                  {editingGoalType && (
                    <Button
                      variant="outline"
                      onClick={() => handleDeleteGoal(editingGoalType)}
                      disabled={isSavingGoal}
                      className="border-red-500/50 text-red-400 hover:bg-red-500/10"
                    >
                      Remover
                    </Button>
                  )}
                  <Button
                    onClick={() => setShowGoalModal(false)}
                    variant="outline"
                    className="flex-1 border-slate-300 dark:border-slate-700"
                  >
                    Cancelar
                  </Button>
                  <Button
                    onClick={handleSaveGoal}
                    disabled={isSavingGoal || !goalTarget}
                    className="flex-1 bg-cyan-600 hover:bg-cyan-700"
                  >
                    {isSavingGoal ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Check className="h-4 w-4 mr-2" />
                        Salvar
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Seção: Perfil Clínico (Clinical Insights) — STARTER+ */}
        {isStarterPlus ? (
          <div className="mb-8">
            <ClinicalInsights 
              topTags={clinicalStats?.topTags || []}
              totalTags={clinicalStats?.totalTags || 0}
              mostFrequentTag={clinicalStats?.mostFrequentTag || null}
            />
          </div>
        ) : (
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8 opacity-60">
            <CardContent className="py-10 text-center">
              <BarChart3 className="h-10 w-10 mx-auto text-slate-400 mb-3" />
              <p className="text-slate-500 dark:text-slate-400 font-medium mb-1">Perfil Clínico</p>
              <p className="text-slate-400 dark:text-slate-500 text-sm">Disponível a partir do plano Starter.</p>
            </CardContent>
          </Card>
        )}

        {/* Gráfico de Atendimentos */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-blue-500" />
                Histórico de Atendimentos
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setChartView('daily')}
                  className={`${
                    chartView === 'daily'
                      ? "bg-blue-500/20 border-blue-500 text-blue-400"
                      : "border-slate-700 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Diário
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setChartView('weekly')}
                  className={`${
                    chartView === 'weekly'
                      ? "bg-blue-500/20 border-blue-500 text-blue-400"
                      : "border-slate-700 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Semanal
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setChartView('monthly')}
                  className={`${
                    chartView === 'monthly'
                      ? "bg-blue-500/20 border-blue-500 text-blue-400"
                      : "border-slate-700 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Mensal
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div
              ref={attendanceChartWrapRef}
              className="h-80 w-full min-w-0 shrink-0"
            >
              {attendanceChartW > 0 ? (
                <AreaChart
                  width={attendanceChartW}
                  height={ATENDIMENTOS_CHART_HEIGHT}
                  data={getChartData()}
                >
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                  <XAxis 
                    dataKey="label" 
                    stroke={chartColors.axisStroke} 
                    tick={{ fill: chartColors.tickFill, fontSize: 12 }}
                    tickLine={{ stroke: chartColors.tickLine }}
                  />
                  <YAxis 
                    stroke={chartColors.axisStroke}
                    tick={{ fill: chartColors.tickFill, fontSize: 12 }}
                    tickLine={{ stroke: chartColors.tickLine }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: chartColors.tooltipBg, 
                      border: `1px solid ${chartColors.tooltipBorder}`,
                      borderRadius: '8px',
                      color: chartColors.tooltipText
                    }}
                    labelStyle={{ color: chartColors.tooltipLabel }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="value" 
                    stroke="#3b82f6" 
                    strokeWidth={2}
                    fillOpacity={1} 
                    fill="url(#colorValue)" 
                    name="Atendimentos"
                  />
                </AreaChart>
              ) : (
                <div
                  className="h-full w-full animate-pulse rounded-md bg-slate-200/60 dark:bg-slate-700/40"
                  aria-hidden
                />
              )}
            </div>
          </CardContent>
        </Card>

        {/* Estatísticas por Período e Médias */}
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {/* Por Período */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-green-500" />
                Atendimentos por Período
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                  <span className="text-slate-600 dark:text-slate-300">Última Semana</span>
                  <span className="text-xl font-bold text-slate-900 dark:text-white">{stats.periodStats.lastWeek}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                  <span className="text-slate-600 dark:text-slate-300">Último Mês</span>
                  <span className="text-xl font-bold text-slate-900 dark:text-white">{stats.periodStats.lastMonth}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                  <span className="text-slate-600 dark:text-slate-300">Último Trimestre</span>
                  <span className="text-xl font-bold text-slate-900 dark:text-white">{stats.periodStats.lastQuarter}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                  <span className="text-slate-600 dark:text-slate-300">Último Semestre</span>
                  <span className="text-xl font-bold text-slate-900 dark:text-white">{stats.periodStats.lastSemester}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                  <span className="text-slate-600 dark:text-slate-300">Último Ano</span>
                  <span className="text-xl font-bold text-slate-900 dark:text-white">{stats.periodStats.lastYear}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Médias */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Target className="h-5 w-5 text-yellow-500" />
                Suas Médias
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="text-center p-4 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 rounded-lg border border-yellow-500/20">
                  <p className="text-sm text-yellow-600 dark:text-yellow-300 mb-1">Média Diária</p>
                  <p className="text-4xl font-bold text-slate-900 dark:text-white">{stats.averages.perDay.toFixed(1)}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">atendimentos por dia</p>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">Média Semanal</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">{stats.averages.perWeek.toFixed(1)}</p>
                    <p className="text-xs text-slate-500">por semana</p>
                  </div>
                  <div className="text-center p-4 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">Média Mensal</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">{stats.averages.perMonth.toFixed(1)}</p>
                    <p className="text-xs text-slate-500">por mês</p>
                  </div>
                </div>

                {/* Streak Info */}
                <div className="p-4 bg-gradient-to-r from-orange-500/10 to-red-500/10 rounded-lg border border-orange-500/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-orange-600 dark:text-orange-300">Maior Sequência</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white">{stats.streaks.longestStreak} dias</p>
                    </div>
                    <Flame className="h-10 w-10 text-orange-400" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Conquistas */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
          <CardHeader>
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Award className="h-5 w-5 text-purple-500" />
                Conquistas ({unlockedCount}/{stats.achievements.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {stats.achievements.map((achievement) => (
                <div
                  key={achievement.id}
                  className={`p-4 rounded-lg border transition-all ${
                    achievement.unlocked
                      ? "bg-gradient-to-br from-purple-500/20 to-pink-500/10 border-purple-500/30"
                      : "bg-slate-100 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700/50 opacity-60"
                  }`}
                >
                  <div className="text-3xl mb-2">{achievement.icon}</div>
                  <h4 className={`font-semibold mb-1 ${
                    achievement.unlocked ? "text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"
                  }`}>
                    {achievement.title}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mb-2">
                    {achievement.description}
                  </p>
                  {!achievement.unlocked && achievement.progress !== undefined && (
                    <div className="mt-2">
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>{achievement.current}/{achievement.target}</span>
                        <span>{achievement.progress}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-purple-500 rounded-full transition-all"
                          style={{ width: `${achievement.progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {achievement.unlocked && (
                    <span className="inline-block mt-2 text-xs text-green-400 bg-green-400/10 px-2 py-1 rounded">
                      ✓ Desbloqueado
                    </span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Botões Exportar e Compartilhar */}
        <div className="flex justify-center items-center gap-3 flex-wrap">
          <Button
            onClick={exportToPDF}
            disabled={isExporting}
            className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-6 text-lg"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                Exportando...
              </>
            ) : (
              <>
                <Download className="h-5 w-5 mr-2" />
                Exportar Minhas Estatísticas
              </>
            )}
          </Button>
          <ShareButton
            title="Minhas Estatísticas - AI.Evolui"
            url={typeof window !== "undefined" ? window.location.href : ""}
            text={stats ? `Total de atendimentos: ${stats.totalEvolutions} | Pacientes: ${stats.totalPatients} | Dias na plataforma: ${stats.daysSinceRegistration}` : undefined}
            className="p-2.5"
            hidden={!isStarterPlus}
          />
        </div>
      </div>
    </div>
  );
}
