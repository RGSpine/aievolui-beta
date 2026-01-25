"use client";

import { useState, useEffect } from "react";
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
  Trophy
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { 
  getDetailedStats, 
  type DetailedStats,
  type AchievementData 
} from "@/app/actions/stats";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import jsPDF from "jspdf";

type ChartView = 'daily' | 'weekly' | 'monthly';

export default function StatsPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState<DetailedStats | null>(null);
  const [chartView, setChartView] = useState<ChartView>('daily');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const result = await getDetailedStats();
        
        if (!result.success || !result.stats) {
          toast.error(result.error || "Erro ao carregar estatísticas");
          return;
        }

        setStats(result.stats);
      } catch (error) {
        console.error("Erro ao carregar estatísticas:", error);
        toast.error("Erro ao carregar estatísticas");
      } finally {
        setIsLoading(false);
      }
    };

    loadStats();
  }, []);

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
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-400">Carregando estatísticas...</p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-400 mb-4">Não foi possível carregar as estatísticas</p>
          <Link href="/dashboard">
            <Button>Voltar ao Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  const unlockedCount = stats.achievements.filter(a => a.unlocked).length;

  return (
    <div className="min-h-screen bg-slate-950 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao Dashboard
          </Link>
          
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                <BarChart3 className="h-8 w-8 text-blue-500" />
                Minhas Estatísticas
              </h1>
              <p className="text-slate-400">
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
                  <p className="text-sm text-blue-300">Total de Atendimentos</p>
                  <p className="text-3xl font-bold text-white">{stats.totalEvolutions}</p>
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
                  <p className="text-sm text-green-300">Total de Pacientes</p>
                  <p className="text-3xl font-bold text-white">{stats.totalPatients}</p>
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
                  <p className="text-sm text-orange-300">Sequência Atual</p>
                  <p className="text-3xl font-bold text-white">{stats.streaks.currentStreak} dias</p>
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
                  <p className="text-sm text-purple-300">Conquistas</p>
                  <p className="text-3xl font-bold text-white">{unlockedCount}/{stats.achievements.length}</p>
                </div>
                <Trophy className="h-8 w-8 text-purple-400" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Gráfico de Atendimentos */}
        <Card className="bg-slate-900 border-slate-800 mb-8">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-slate-100 flex items-center gap-2">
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
                      : "border-slate-700 text-slate-400"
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
                      : "border-slate-700 text-slate-400"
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
                      : "border-slate-700 text-slate-400"
                  }`}
                >
                  Mensal
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={getChartData()}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis 
                    dataKey="label" 
                    stroke="#64748b" 
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    tickLine={{ stroke: '#475569' }}
                  />
                  <YAxis 
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    tickLine={{ stroke: '#475569' }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#1e293b', 
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      color: '#f1f5f9'
                    }}
                    labelStyle={{ color: '#94a3b8' }}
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
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Estatísticas por Período e Médias */}
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {/* Por Período */}
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-slate-100 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-green-500" />
                Atendimentos por Período
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded-lg">
                  <span className="text-slate-300">Última Semana</span>
                  <span className="text-xl font-bold text-white">{stats.periodStats.lastWeek}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded-lg">
                  <span className="text-slate-300">Último Mês</span>
                  <span className="text-xl font-bold text-white">{stats.periodStats.lastMonth}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded-lg">
                  <span className="text-slate-300">Último Trimestre</span>
                  <span className="text-xl font-bold text-white">{stats.periodStats.lastQuarter}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded-lg">
                  <span className="text-slate-300">Último Semestre</span>
                  <span className="text-xl font-bold text-white">{stats.periodStats.lastSemester}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded-lg">
                  <span className="text-slate-300">Último Ano</span>
                  <span className="text-xl font-bold text-white">{stats.periodStats.lastYear}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Médias */}
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-slate-100 flex items-center gap-2">
                <Target className="h-5 w-5 text-yellow-500" />
                Suas Médias
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="text-center p-4 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 rounded-lg border border-yellow-500/20">
                  <p className="text-sm text-yellow-300 mb-1">Média Diária</p>
                  <p className="text-4xl font-bold text-white">{stats.averages.perDay.toFixed(1)}</p>
                  <p className="text-xs text-slate-400 mt-1">atendimentos por dia</p>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 bg-slate-800/50 rounded-lg">
                    <p className="text-sm text-slate-400 mb-1">Média Semanal</p>
                    <p className="text-2xl font-bold text-white">{stats.averages.perWeek.toFixed(1)}</p>
                    <p className="text-xs text-slate-500">por semana</p>
                  </div>
                  <div className="text-center p-4 bg-slate-800/50 rounded-lg">
                    <p className="text-sm text-slate-400 mb-1">Média Mensal</p>
                    <p className="text-2xl font-bold text-white">{stats.averages.perMonth.toFixed(1)}</p>
                    <p className="text-xs text-slate-500">por mês</p>
                  </div>
                </div>

                {/* Streak Info */}
                <div className="p-4 bg-gradient-to-r from-orange-500/10 to-red-500/10 rounded-lg border border-orange-500/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-orange-300">Maior Sequência</p>
                      <p className="text-2xl font-bold text-white">{stats.streaks.longestStreak} dias</p>
                    </div>
                    <Flame className="h-10 w-10 text-orange-400" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Conquistas */}
        <Card className="bg-slate-900 border-slate-800 mb-8">
          <CardHeader>
            <CardTitle className="text-slate-100 flex items-center gap-2">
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
                      : "bg-slate-800/30 border-slate-700/50 opacity-60"
                  }`}
                >
                  <div className="text-3xl mb-2">{achievement.icon}</div>
                  <h4 className={`font-semibold mb-1 ${
                    achievement.unlocked ? "text-white" : "text-slate-400"
                  }`}>
                    {achievement.title}
                  </h4>
                  <p className="text-xs text-slate-400 mb-2">
                    {achievement.description}
                  </p>
                  {!achievement.unlocked && achievement.progress !== undefined && (
                    <div className="mt-2">
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>{achievement.current}/{achievement.target}</span>
                        <span>{achievement.progress}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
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

        {/* Botão Exportar */}
        <div className="flex justify-center">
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
        </div>
      </div>
    </div>
  );
}
