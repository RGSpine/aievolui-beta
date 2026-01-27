"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// Interface para paciente com última evolução
export interface PatientWithLastEvolution {
  id: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  lastEvolutionDate: Date | null;
  evolutionCount: number;
}

// Interface para evolução
export interface EvolutionSummary {
  id: string;
  date: Date;
  content: string | null;
  pdfUrl: string | null;
}

// Resultado da listagem de pacientes
export interface GetPatientsResult {
  success: boolean;
  patients?: PatientWithLastEvolution[];
  error?: string;
}

// Resultado das evoluções de um paciente
export interface GetPatientEvolutionsResult {
  success: boolean;
  patient?: {
    id: string;
    name: string;
    age: string | null;
    diagnosis: string | null;
  };
  evolutions?: EvolutionSummary[];
  error?: string;
}

// Função auxiliar para obter o usuário logado
async function getAuthenticatedUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [
        { id: authUser.id },
        { email: authUser.email }
      ]
    },
    select: { id: true },
  });

  return dbUser;
}

// Listar pacientes do usuário logado com última evolução
export async function getMyPatients(): Promise<GetPatientsResult> {
  try {
    const dbUser = await getAuthenticatedUser();

    if (!dbUser) {
      return {
        success: false,
        error: "Usuário não autenticado.",
      };
    }

    // Buscar pacientes do usuário com contagem e última evolução
    const patients = await prisma.patient.findMany({
      where: { userId: dbUser.id },
      include: {
        evolutions: {
          orderBy: { date: 'desc' },
          take: 1,
          select: { date: true },
        },
        _count: {
          select: { evolutions: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const patientsWithEvolutions: PatientWithLastEvolution[] = patients.map((p) => ({
      id: p.id,
      name: p.name,
      age: p.age,
      diagnosis: p.diagnosis,
      lastEvolutionDate: p.evolutions[0]?.date || null,
      evolutionCount: p._count.evolutions,
    }));

    return {
      success: true,
      patients: patientsWithEvolutions,
    };
  } catch (error) {
    console.error("Erro ao listar pacientes:", error);
    return {
      success: false,
      error: "Erro ao carregar pacientes.",
    };
  }
}

// Buscar evoluções de um paciente específico
export async function getPatientEvolutions(patientId: string): Promise<GetPatientEvolutionsResult> {
  try {
    const dbUser = await getAuthenticatedUser();

    if (!dbUser) {
      return {
        success: false,
        error: "Usuário não autenticado.",
      };
    }

    // Buscar paciente (garante que pertence ao usuário - LGPD)
    const patient = await prisma.patient.findFirst({
      where: {
        id: patientId,
        userId: dbUser.id, // Só pode ver seus próprios pacientes
      },
      select: {
        id: true,
        name: true,
        age: true,
        diagnosis: true,
      },
    });

    if (!patient) {
      return {
        success: false,
        error: "Paciente não encontrado ou acesso negado.",
      };
    }

    // Buscar evoluções ordenadas por data (mais recente primeiro)
    const evolutions = await prisma.evolution.findMany({
      where: { patientId: patient.id },
      orderBy: { date: 'desc' },
      select: {
        id: true,
        date: true,
        content: true,
        pdfUrl: true,
      },
    });

    return {
      success: true,
      patient,
      evolutions,
    };
  } catch (error) {
    console.error("Erro ao buscar evoluções:", error);
    return {
      success: false,
      error: "Erro ao carregar evoluções.",
    };
  }
}

export interface CreatePatientInput {
  nome: string;
  idade?: string;
  diagnostico?: string;
  historico?: string;
}

export interface CreatePatientResult {
  success: boolean;
  patientId?: string;
  error?: string;
}

export async function createPatient(
  data: CreatePatientInput
): Promise<CreatePatientResult> {
  try {
    // Validação básica
    if (!data.nome || data.nome.trim().length === 0) {
      return {
        success: false,
        error: "Nome do paciente é obrigatório",
      };
    }

    // Obter o usuário logado
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();

    if (authError || !authUser) {
      return {
        success: false,
        error: "Usuário não autenticado. Faça login para criar pacientes.",
      };
    }

    // Buscar o userId no banco Prisma
    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [
          { id: authUser.id },
          { email: authUser.email }
        ]
      },
      select: { id: true },
    });

    if (!dbUser) {
      return {
        success: false,
        error: "Usuário não encontrado no sistema.",
      };
    }

    // Criar paciente vinculado ao usuário logado
    const patient = await prisma.patient.create({
      data: {
        name: data.nome.trim(),
        age: data.idade?.trim() || null,
        diagnosis: data.diagnostico?.trim() || null,
        history: data.historico?.trim() || null,
        userId: dbUser.id, // Vincula ao usuário logado
      },
    });

    // Revalidar a página de pacientes
    revalidatePath("/dashboard/patients");

    return {
      success: true,
      patientId: patient.id,
    };
  } catch (error) {
    console.error("Erro ao criar paciente:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao criar paciente",
    };
  }
}

// Interface para salvar evolução
export interface SaveEvolutionInput {
  patientName: string;
  patientAge?: string;
  patientDiagnosis?: string;
  content: string;
  examsAnalysis?: string;
  pdfUrl?: string;
}

export interface SaveEvolutionResult {
  success: boolean;
  evolutionId?: string;
  patientId?: string;
  isNewPatient?: boolean;
  error?: string;
}

// Salvar evolução (cria paciente se não existir)
export async function saveEvolution(
  data: SaveEvolutionInput
): Promise<SaveEvolutionResult> {
  try {
    // Validação básica
    if (!data.patientName || data.patientName.trim().length === 0) {
      return {
        success: false,
        error: "Nome do paciente é obrigatório para salvar a evolução.",
      };
    }

    // Obter usuário autenticado
    const dbUser = await getAuthenticatedUser();

    if (!dbUser) {
      return {
        success: false,
        error: "Usuário não autenticado.",
      };
    }

    const patientName = data.patientName.trim();
    let isNewPatient = false;

    // Verificar se já existe um paciente com este nome para este usuário
    let patient = await prisma.patient.findFirst({
      where: {
        userId: dbUser.id,
        name: {
          equals: patientName,
          mode: 'insensitive', // Case insensitive
        },
      },
    });

    // Se não existir, criar novo paciente
    if (!patient) {
      patient = await prisma.patient.create({
        data: {
          name: patientName,
          age: data.patientAge?.trim() || null,
          diagnosis: data.patientDiagnosis?.trim() || null,
          userId: dbUser.id,
        },
      });
      isNewPatient = true;
      console.log(`✅ [saveEvolution] Novo paciente criado: ${patientName}`);
    } else {
      // Atualizar dados do paciente se fornecidos
      if (data.patientAge || data.patientDiagnosis) {
        patient = await prisma.patient.update({
          where: { id: patient.id },
          data: {
            age: data.patientAge?.trim() || patient.age,
            diagnosis: data.patientDiagnosis?.trim() || patient.diagnosis,
          },
        });
      }
      console.log(`✅ [saveEvolution] Paciente existente encontrado: ${patientName}`);
    }

    // Montar conteúdo completo (evolução + exames se houver)
    let fullContent = data.content || "";
    if (data.examsAnalysis && data.examsAnalysis.trim() !== "") {
      fullContent += "\n\n---\n\nEXAMES COMPLEMENTARES:\n" + data.examsAnalysis;
    }

    // Criar a evolução
    const evolution = await prisma.evolution.create({
      data: {
        patientId: patient.id,
        content: fullContent,
        pdfUrl: data.pdfUrl || null,
        date: new Date(),
      },
    });

    console.log(`✅ [saveEvolution] Evolução salva: ${evolution.id}`);

    // Revalidar páginas
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/patients");
    revalidatePath(`/dashboard/patients/${patient.id}`);

    return {
      success: true,
      evolutionId: evolution.id,
      patientId: patient.id,
      isNewPatient,
    };
  } catch (error) {
    console.error("❌ [saveEvolution] Erro ao salvar evolução:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao salvar evolução",
    };
  }
}

// Buscar estatísticas do usuário logado
export interface UserStats {
  totalPatients: number;
  totalEvolutions: number;
}

export interface GetUserStatsResult {
  success: boolean;
  stats?: UserStats;
  error?: string;
}

export async function getMyStats(): Promise<GetUserStatsResult> {
  try {
    const dbUser = await getAuthenticatedUser();

    if (!dbUser) {
      return {
        success: false,
        error: "Usuário não autenticado.",
      };
    }

    const [totalPatients, totalEvolutions] = await Promise.all([
      prisma.patient.count({
        where: { userId: dbUser.id },
      }),
      prisma.evolution.count({
        where: {
          patient: { userId: dbUser.id },
        },
      }),
    ]);

    return {
      success: true,
      stats: {
        totalPatients,
        totalEvolutions,
      },
    };
  } catch (error) {
    console.error("Erro ao buscar estatísticas:", error);
    return {
      success: false,
      error: "Erro ao carregar estatísticas.",
    };
  }
}

// ========== DELETAR PACIENTE ==========

export interface DeletePatientResult {
  success: boolean;
  error?: string;
}

// Deletar paciente e todas as suas evoluções
export async function deletePatient(patientId: string): Promise<DeletePatientResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return { success: false, error: "Usuário não autenticado" };
    }

    // Buscar o usuário no banco
    const dbUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true },
    });

    if (!dbUser) {
      return { success: false, error: "Usuário não encontrado" };
    }

    // Verificar se o paciente pertence ao usuário
    const patient = await prisma.patient.findFirst({
      where: {
        id: patientId,
        userId: dbUser.id,
      },
    });

    if (!patient) {
      return { success: false, error: "Paciente não encontrado ou não pertence a você" };
    }

    // Deletar o paciente (as evoluções serão deletadas em cascata pelo onDelete: Cascade)
    await prisma.patient.delete({
      where: { id: patientId },
    });

    // Revalidar páginas
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/patients");

    return { success: true };
  } catch (error) {
    console.error("Erro ao deletar paciente:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao deletar paciente",
    };
  }
}

// ========== DELETAR EVOLUÇÃO ==========

export interface DeleteEvolutionResult {
  success: boolean;
  error?: string;
}

// Deletar uma evolução específica
export async function deleteEvolution(evolutionId: string): Promise<DeleteEvolutionResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return { success: false, error: "Usuário não autenticado" };
    }

    // Buscar o usuário no banco
    const dbUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true },
    });

    if (!dbUser) {
      return { success: false, error: "Usuário não encontrado" };
    }

    // Verificar se a evolução pertence a um paciente do usuário
    const evolution = await prisma.evolution.findFirst({
      where: {
        id: evolutionId,
        patient: {
          userId: dbUser.id,
        },
      },
      select: {
        id: true,
        patientId: true,
      },
    });

    if (!evolution) {
      return { success: false, error: "Evolução não encontrada ou não pertence a você" };
    }

    // Deletar a evolução
    await prisma.evolution.delete({
      where: { id: evolutionId },
    });

    // Revalidar páginas
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/patients");
    revalidatePath(`/dashboard/patients/${evolution.patientId}`);

    return { success: true };
  } catch (error) {
    console.error("Erro ao deletar evolução:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao deletar evolução",
    };
  }
}

