"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// Tipos para estatísticas
export interface DailyStats {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface PeriodStats {
  lastWeek: number;
  lastMonth: number;
  lastQuarter: number;
  lastSemester: number;
  lastYear: number;
  allTime: number;
}

export interface AverageStats {
  perDay: number;
  perWeek: number;
  perMonth: number;
}

export interface StreakStats {
  currentStreak: number; // dias consecutivos com atendimento
  longestStreak: number;
  lastActivityDate: string | null;
}

export interface AchievementData {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
  progress?: number; // 0-100
  target?: number;
  current?: number;
}

export interface DetailedStats {
  // Totais
  totalEvolutions: number;
  totalPatients: number;
  
  // Por período
  periodStats: PeriodStats;
  
  // Médias
  averages: AverageStats;
  
  // Streaks
  streaks: StreakStats;
  
  // Dados para gráfico (últimos 30 dias)
  dailyData: DailyStats[];
  
  // Dados para gráfico semanal (últimas 12 semanas)
  weeklyData: { week: string; count: number }[];
  
  // Dados para gráfico mensal (últimos 12 meses)
  monthlyData: { month: string; count: number }[];
  
  // Conquistas
  achievements: AchievementData[];
  
  // Primeiro atendimento
  firstEvolutionDate: string | null;
  
  // Dias desde o registro
  daysSinceRegistration: number;
}

export interface GetDetailedStatsResult {
  success: boolean;
  stats?: DetailedStats;
  error?: string;
}

// Helper: Calcular início de períodos
function getDateRanges() {
  const now = new Date();
  
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - 7);
  startOfWeek.setHours(0, 0, 0, 0);
  
  const startOfMonth = new Date(now);
  startOfMonth.setDate(now.getDate() - 30);
  startOfMonth.setHours(0, 0, 0, 0);
  
  const startOfQuarter = new Date(now);
  startOfQuarter.setDate(now.getDate() - 90);
  startOfQuarter.setHours(0, 0, 0, 0);
  
  const startOfSemester = new Date(now);
  startOfSemester.setDate(now.getDate() - 180);
  startOfSemester.setHours(0, 0, 0, 0);
  
  const startOfYear = new Date(now);
  startOfYear.setDate(now.getDate() - 365);
  startOfYear.setHours(0, 0, 0, 0);
  
  return {
    now,
    startOfWeek,
    startOfMonth,
    startOfQuarter,
    startOfSemester,
    startOfYear,
  };
}

// Helper: Calcular streak
function calculateStreak(evolutions: { createdAt: Date }[]): StreakStats {
  if (evolutions.length === 0) {
    return { currentStreak: 0, longestStreak: 0, lastActivityDate: null };
  }
  
  // Ordenar por data (mais recente primeiro)
  const sorted = [...evolutions].sort((a, b) => 
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  
  const lastActivityDate = sorted[0].createdAt.toISOString().split('T')[0];
  
  // Agrupar por dia
  const daySet = new Set<string>();
  sorted.forEach(e => {
    daySet.add(new Date(e.createdAt).toISOString().split('T')[0]);
  });
  
  const uniqueDays = Array.from(daySet).sort().reverse();
  
  // Calcular streak atual
  let currentStreak = 0;
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  
  // Verificar se há atividade hoje ou ontem para começar a contar
  if (uniqueDays[0] === today || uniqueDays[0] === yesterday) {
    currentStreak = 1;
    let expectedDate = new Date(uniqueDays[0]);
    
    for (let i = 1; i < uniqueDays.length; i++) {
      expectedDate.setDate(expectedDate.getDate() - 1);
      const expectedStr = expectedDate.toISOString().split('T')[0];
      
      if (uniqueDays[i] === expectedStr) {
        currentStreak++;
      } else {
        break;
      }
    }
  }
  
  // Calcular maior streak de todos os tempos
  let longestStreak = 1;
  let tempStreak = 1;
  
  for (let i = 1; i < uniqueDays.length; i++) {
    const current = new Date(uniqueDays[i - 1]);
    const prev = new Date(uniqueDays[i]);
    const diffDays = Math.floor((current.getTime() - prev.getTime()) / 86400000);
    
    if (diffDays === 1) {
      tempStreak++;
      longestStreak = Math.max(longestStreak, tempStreak);
    } else {
      tempStreak = 1;
    }
  }
  
  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    lastActivityDate,
  };
}

// Helper: Calcular conquistas
function calculateAchievements(
  totalEvolutions: number,
  totalPatients: number,
  streaks: StreakStats,
  daysSinceRegistration: number
): AchievementData[] {
  const achievements: AchievementData[] = [];
  
  // Conquistas de quantidade de evoluções
  const evolutionMilestones = [
    { id: 'evo_1', count: 1, title: 'Primeira Evolução', desc: 'Criou sua primeira evolução', icon: '🎯' },
    { id: 'evo_10', count: 10, title: 'Iniciante', desc: 'Completou 10 evoluções', icon: '⭐' },
    { id: 'evo_50', count: 50, title: 'Praticante', desc: 'Completou 50 evoluções', icon: '🌟' },
    { id: 'evo_100', count: 100, title: 'Experiente', desc: 'Completou 100 evoluções', icon: '💫' },
    { id: 'evo_250', count: 250, title: 'Veterano', desc: 'Completou 250 evoluções', icon: '🏆' },
    { id: 'evo_500', count: 500, title: 'Mestre', desc: 'Completou 500 evoluções', icon: '👑' },
    { id: 'evo_1000', count: 1000, title: 'Lenda', desc: 'Completou 1000 evoluções', icon: '🔥' },
  ];
  
  evolutionMilestones.forEach(m => {
    const unlocked = totalEvolutions >= m.count;
    const nextMilestone = evolutionMilestones.find(x => x.count > totalEvolutions);
    
    achievements.push({
      id: m.id,
      title: m.title,
      description: m.desc,
      icon: m.icon,
      unlocked,
      progress: unlocked ? 100 : Math.min(99, Math.round((totalEvolutions / m.count) * 100)),
      target: m.count,
      current: totalEvolutions,
    });
  });
  
  // Conquistas de pacientes
  const patientMilestones = [
    { id: 'pat_5', count: 5, title: 'Consultório', desc: 'Atendeu 5 pacientes diferentes', icon: '👥' },
    { id: 'pat_25', count: 25, title: 'Clínica', desc: 'Atendeu 25 pacientes diferentes', icon: '🏥' },
    { id: 'pat_100', count: 100, title: 'Hospital', desc: 'Atendeu 100 pacientes diferentes', icon: '🏨' },
  ];
  
  patientMilestones.forEach(m => {
    achievements.push({
      id: m.id,
      title: m.title,
      description: m.desc,
      icon: m.icon,
      unlocked: totalPatients >= m.count,
      progress: Math.min(100, Math.round((totalPatients / m.count) * 100)),
      target: m.count,
      current: totalPatients,
    });
  });
  
  // Conquistas de streak
  const streakMilestones = [
    { id: 'streak_3', count: 3, title: 'Consistente', desc: '3 dias consecutivos', icon: '🔥' },
    { id: 'streak_7', count: 7, title: 'Semana Perfeita', desc: '7 dias consecutivos', icon: '📅' },
    { id: 'streak_30', count: 30, title: 'Mês de Foco', desc: '30 dias consecutivos', icon: '📆' },
  ];
  
  streakMilestones.forEach(m => {
    achievements.push({
      id: m.id,
      title: m.title,
      description: m.desc,
      icon: m.icon,
      unlocked: streaks.longestStreak >= m.count,
      progress: Math.min(100, Math.round((streaks.currentStreak / m.count) * 100)),
      target: m.count,
      current: streaks.currentStreak,
    });
  });
  
  return achievements;
}

// Obter estatísticas detalhadas
export async function getDetailedStats(): Promise<GetDetailedStatsResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    // Log para debug em produção
    if (process.env.NODE_ENV === 'production') {
      console.log("[getDetailedStats] Auth check:", { 
        hasUser: !!authUser, 
        email: authUser?.email || 'null',
        error: authError?.message || 'none' 
      });
    }
    
    if (authError || !authUser?.email) {
      console.warn("[getDetailedStats] Autenticação falhou:", authError?.message || "Sem email");
      return { success: false, error: "Usuário não autenticado" };
    }

    const user = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, createdAt: true },
    });

    if (!user) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const ranges = getDateRanges();

    // Contar pacientes
    const totalPatients = await prisma.patient.count({
      where: { userId: user.id },
    });

    // Buscar todas as evoluções do usuário (através dos pacientes)
    const evolutions = await prisma.evolution.findMany({
      where: { 
        patient: {
          userId: user.id
        }
      },
      select: { id: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    const totalEvolutions = evolutions.length;

    // Estatísticas por período
    const periodStats: PeriodStats = {
      lastWeek: evolutions.filter(e => new Date(e.createdAt) >= ranges.startOfWeek).length,
      lastMonth: evolutions.filter(e => new Date(e.createdAt) >= ranges.startOfMonth).length,
      lastQuarter: evolutions.filter(e => new Date(e.createdAt) >= ranges.startOfQuarter).length,
      lastSemester: evolutions.filter(e => new Date(e.createdAt) >= ranges.startOfSemester).length,
      lastYear: evolutions.filter(e => new Date(e.createdAt) >= ranges.startOfYear).length,
      allTime: totalEvolutions,
    };

    // Calcular dias desde registro
    const daysSinceRegistration = Math.floor(
      (Date.now() - new Date(user.createdAt).getTime()) / 86400000
    ) + 1;

    // Médias
    const averages: AverageStats = {
      perDay: daysSinceRegistration > 0 ? Math.round((totalEvolutions / daysSinceRegistration) * 100) / 100 : 0,
      perWeek: daysSinceRegistration >= 7 ? Math.round((periodStats.lastMonth / 4) * 100) / 100 : periodStats.lastWeek,
      perMonth: daysSinceRegistration >= 30 ? Math.round((periodStats.lastQuarter / 3) * 100) / 100 : periodStats.lastMonth,
    };

    // Streaks
    const streaks = calculateStreak(evolutions);

    // Dados diários (últimos 30 dias)
    const dailyData: DailyStats[] = [];
    for (let i = 29; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      const count = evolutions.filter(e => 
        new Date(e.createdAt).toISOString().split('T')[0] === dateStr
      ).length;
      
      dailyData.push({ date: dateStr, count });
    }

    // Dados semanais (últimas 12 semanas)
    const weeklyData: { week: string; count: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - (i * 7) - weekStart.getDay());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      
      const count = evolutions.filter(e => {
        const d = new Date(e.createdAt);
        return d >= weekStart && d <= weekEnd;
      }).length;
      
      const weekLabel = `${weekStart.getDate()}/${weekStart.getMonth() + 1}`;
      weeklyData.push({ week: weekLabel, count });
    }

    // Dados mensais (últimos 12 meses)
    const monthlyData: { month: string; count: number }[] = [];
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    
    for (let i = 11; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const year = date.getFullYear();
      const month = date.getMonth();
      
      const count = evolutions.filter(e => {
        const d = new Date(e.createdAt);
        return d.getMonth() === month && d.getFullYear() === year;
      }).length;
      
      monthlyData.push({ 
        month: `${monthNames[month]}/${year.toString().slice(-2)}`, 
        count 
      });
    }

    // Conquistas
    const achievements = calculateAchievements(
      totalEvolutions,
      totalPatients,
      streaks,
      daysSinceRegistration
    );

    // Primeira evolução
    const firstEvolution = evolutions.length > 0 
      ? evolutions[evolutions.length - 1].createdAt.toISOString().split('T')[0]
      : null;

    return {
      success: true,
      stats: {
        totalEvolutions,
        totalPatients,
        periodStats,
        averages,
        streaks,
        dailyData,
        weeklyData,
        monthlyData,
        achievements,
        firstEvolutionDate: firstEvolution,
        daysSinceRegistration,
      },
    };
  } catch (error) {
    console.error("Erro ao obter estatísticas:", error);
    return { success: false, error: "Erro ao carregar estatísticas" };
  }
}
