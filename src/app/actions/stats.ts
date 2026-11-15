"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";
import { getClinicalProfileSnapshot } from "@/lib/clinical-chat/clinical-profile-snapshot";
import {
  buildDetailedStatsForUser,
  type AchievementData as LibAchievementData,
  type AverageStats as LibAverageStats,
  type DailyStats as LibDailyStats,
  type DetailedStats as LibDetailedStats,
  type PeriodStats as LibPeriodStats,
  type StreakStats as LibStreakStats,
} from "@/lib/stats/build-detailed-stats";

// ============ TIPOS PARA CLINICAL STATS ============

export interface TagCount {
  tag: string;
  count: number;
}

export interface ClinicalStatsResult {
  success: boolean;
  data?: {
    topTags: TagCount[];
    totalTags: number;
    mostFrequentTag: string | null;
    monthTagCount?: number;
  };
  error?: string;
}

// ============ TIPOS PARA ESTATÍSTICAS GERAIS ============

// Tipos para estatísticas
export type DailyStats = LibDailyStats;
export type PeriodStats = LibPeriodStats;
export type AverageStats = LibAverageStats;
export type StreakStats = LibStreakStats;
export type AchievementData = LibAchievementData;
export type DetailedStats = LibDetailedStats;

export interface GetDetailedStatsResult {
  success: boolean;
  stats?: DetailedStats;
  error?: string;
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

    const stats = await buildDetailedStatsForUser(user.id, user.createdAt);
    return { success: true, stats };
  } catch (error) {
    console.error("Erro ao obter estatísticas:", error);
    return { success: false, error: "Erro ao carregar estatísticas" };
  }
}

// ============ FUNÇÕES DE ADMINISTRAÇÃO ============

interface FixResult {
  success: boolean;
  message: string;
  details?: {
    totalPatients: number;
    patientsFixed: number;
    patientsNotFixed: number;
    userMappings: { email: string; patients: number }[];
  };
}

/**
 * CORREÇÃO INTELIGENTE: Identifica o verdadeiro dono de cada paciente
 * baseado no email contido no pdfUrl das evoluções
 * 
 * O pdfUrl tem formato: userId_email_normalizado/timestamp-patientName.pdf
 * Exemplo: joao_exemplo_com/1234567890-Maria.pdf
 */
export async function fixPatientOwnershipSmart(): Promise<FixResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return { success: false, message: "Usuário não autenticado" };
    }

    // Verificar se é admin
    const adminUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, role: true },
    });

    if (!adminUser || !hasAdminRole(adminUser.role, authUser.email)) {
      return { success: false, message: "Apenas administradores podem executar esta ação" };
    }

    // Buscar todos os usuários
    const allUsers = await prisma.user.findMany({
      select: { id: true, email: true },
    });

    // Criar mapeamento de email normalizado -> userId
    const emailToUserId: Record<string, string> = {};
    for (const user of allUsers) {
      if (user.email) {
        // Normalizar email da mesma forma que é feito no pdfUrl
        const normalizedEmail = user.email.replace(/[^a-zA-Z0-9]/g, '_');
        emailToUserId[normalizedEmail.toLowerCase()] = user.id;
      }
    }

    console.log("[FIX] Mapeamento de emails:", Object.keys(emailToUserId));

    // Primeiro, desvincular TODOS os pacientes
    await prisma.patient.updateMany({
      data: { userId: null },
    });
    console.log("[FIX] Todos os pacientes desvinculados");

    // Buscar todas as evoluções com pdfUrl
    const evolutions = await prisma.evolution.findMany({
      where: { pdfUrl: { not: null } },
      select: { 
        id: true, 
        pdfUrl: true, 
        patientId: true,
        patient: { select: { id: true, name: true } }
      },
    });

    console.log(`[FIX] ${evolutions.length} evoluções com pdfUrl encontradas`);

    // Mapear patientId -> userId (baseado no pdfUrl)
    const patientToUser: Record<string, string> = {};
    const userPatientCount: Record<string, number> = {};

    for (const evo of evolutions) {
      if (!evo.pdfUrl) continue;

      // Extrair o email normalizado do pdfUrl
      // Formato: https://...supabase.../evolutions/email_normalizado/timestamp-nome.pdf
      const urlParts = evo.pdfUrl.split('/');
      const emailPart = urlParts.find((part, index) => {
        // O email está após "evolutions" e antes do arquivo
        const prevPart = urlParts[index - 1];
        return prevPart === 'evolutions' || (part.includes('_') && !part.includes('.pdf'));
      });

      if (emailPart && !emailPart.includes('.pdf')) {
        const normalizedEmail = emailPart.toLowerCase();
        const userId = emailToUserId[normalizedEmail];

        if (userId && evo.patientId) {
          // Só atribuir se ainda não foi atribuído (primeira evolução define o dono)
          if (!patientToUser[evo.patientId]) {
            patientToUser[evo.patientId] = userId;
            userPatientCount[userId] = (userPatientCount[userId] || 0) + 1;
            console.log(`[FIX] Paciente ${evo.patient?.name} -> User ${normalizedEmail}`);
          }
        }
      }
    }

    // Aplicar as correções
    let patientsFixed = 0;
    for (const [patientId, userId] of Object.entries(patientToUser)) {
      await prisma.patient.update({
        where: { id: patientId },
        data: { userId: userId },
      });
      patientsFixed++;
    }

    // Contar pacientes não corrigidos
    const totalPatients = await prisma.patient.count();
    const patientsNotFixed = totalPatients - patientsFixed;

    // Criar resumo por usuário
    const userMappings: { email: string; patients: number }[] = [];
    for (const user of allUsers) {
      if (user.email) {
        const count = await prisma.patient.count({ where: { userId: user.id } });
        if (count > 0) {
          userMappings.push({ email: user.email, patients: count });
        }
      }
    }

    console.log("[FIX] Correção concluída:", {
      totalPatients,
      patientsFixed,
      patientsNotFixed,
      userMappings
    });

    return {
      success: true,
      message: `Correção concluída! ${patientsFixed} pacientes vinculados corretamente.`,
      details: {
        totalPatients,
        patientsFixed,
        patientsNotFixed,
        userMappings
      }
    };
  } catch (error) {
    console.error("Erro ao corrigir ownership:", error);
    return { success: false, message: `Erro ao corrigir: ${error instanceof Error ? error.message : 'Desconhecido'}` };
  }
}

// ============ CLINICAL STATS (CLINICAL TAGGER) ============
// Usa o sistema unificado de taxonomia clínica com termos guarda-chuva

/**
 * Busca estatísticas clínicas do Perfil Clínico (ramos guarda-chuva).
 * Delega à mesma agregação usada pelas Indicações da Ester.
 */
export async function getClinicalStats(): Promise<ClinicalStatsResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return { success: false, error: "Usuário não autenticado" };
    }

    const user = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true },
    });

    if (!user) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const snapshot = await getClinicalProfileSnapshot(user.id);

    return {
      success: true,
      data: {
        topTags: snapshot.topTags,
        totalTags: snapshot.totalTags,
        mostFrequentTag: snapshot.mostFrequentTag,
        monthTagCount: snapshot.monthTagCount,
      },
    };
  } catch (error) {
    console.error("Erro ao obter estatísticas clínicas:", error);
    return { success: false, error: "Erro ao carregar estatísticas clínicas" };
  }
}
