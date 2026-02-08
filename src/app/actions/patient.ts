"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { extractTagFromMeta, normalizeToUmbrella } from "@/lib/clinical-taxonomy";

// Interface para paciente com última evolução
export interface PatientWithLastEvolution {
  id: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  clinicalSummary: string | null;  // Resumo clínico gerado pela IA
  firstEvolutionDate: Date | null; // Data da primeira evolução (início do tratamento)
  lastEvolutionDate: Date | null;  // Data da última evolução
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

// Listar pacientes do usuário logado com primeira e última evolução
export async function getMyPatients(): Promise<GetPatientsResult> {
  try {
    const dbUser = await getAuthenticatedUser();

    if (!dbUser) {
      return {
        success: false,
        error: "Usuário não autenticado.",
      };
    }

    // Buscar pacientes do usuário com contagem de evoluções
    const patients = await prisma.patient.findMany({
      where: { userId: dbUser.id },
      include: {
        evolutions: {
          orderBy: { date: 'asc' },
          select: { date: true },
        },
        _count: {
          select: { evolutions: true },
        },
      },
      orderBy: [
        { lastVisit: 'desc' },
        { updatedAt: 'desc' }
      ],
    });

    const patientsWithEvolutions: PatientWithLastEvolution[] = patients.map((p) => {
      const evolutionDates = p.evolutions.map(e => e.date);
      const firstDate = evolutionDates.length > 0 ? evolutionDates[0] : null;
      const lastDate = evolutionDates.length > 0 ? evolutionDates[evolutionDates.length - 1] : null;
      
      return {
        id: p.id,
        name: p.name,
        age: p.age,
        diagnosis: p.diagnosis,
        clinicalSummary: p.clinicalSummary,
        firstEvolutionDate: firstDate,
        lastEvolutionDate: lastDate || p.lastVisit || null,
        evolutionCount: p._count.evolutions,
      };
    });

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
  clinicalMeta?: Record<string, string | undefined>; // Metadados clínicos da IA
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

    // Gerar tags para o Perfil Clínico
    let tags: string[] = [];
    
    // Tentar extrair tags do clinicalMeta (se enviado pelo frontend)
    if (data.clinicalMeta) {
      tags = extractTagFromMeta(data.clinicalMeta);
      console.log(`[saveEvolution] Tags do clinicalMeta: ${tags.join(', ') || 'nenhuma'}`);
    }
    
    // Se não conseguiu tags do clinicalMeta, tentar extrair do diagnóstico
    if (tags.length === 0 && data.patientDiagnosis) {
      const diagTag = normalizeToUmbrella(data.patientDiagnosis);
      if (diagTag) {
        tags = [diagTag];
        console.log(`[saveEvolution] Tag do diagnóstico: ${diagTag}`);
      }
    }

    // Criar a evolução COM tags
    const evolution = await prisma.evolution.create({
      data: {
        patientId: patient.id,
        content: fullContent,
        pdfUrl: data.pdfUrl || null,
        date: new Date(),
        tags: tags,
        clinicalMeta: data.clinicalMeta || undefined,
      },
    });

    console.log(`✅ [saveEvolution] Evolução salva: ${evolution.id}`);

    // Atualizar resumo clínico do paciente (Prontuário Vivo)
    // Executar em background para não atrasar a resposta
    updatePatientSummary(patient.id).catch((err) => {
      console.error("❌ [saveEvolution] Erro ao atualizar resumo:", err);
    });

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

// ========== PRONTUÁRIO VIVO - RESUMO CLÍNICO ==========

export interface PatientMetrics {
  eva?: number[];           // Escala Visual Analógica de dor
  peso?: number[];          // Peso em kg
  amplitude?: number[];     // Amplitude de movimento
  humor?: string[];         // Para psicólogos
  adesao?: string[];        // Adesão ao tratamento
  [key: string]: unknown;   // Flexível para outras métricas
}

export interface UpdatePatientSummaryResult {
  success: boolean;
  summary?: string;
  metrics?: PatientMetrics;
  error?: string;
}

/**
 * Atualiza o resumo clínico do paciente usando IA
 * Chamado automaticamente após cada nova evolução
 */
export async function updatePatientSummary(patientId: string): Promise<UpdatePatientSummaryResult> {
  try {
    // Buscar paciente com suas evoluções e dados do profissional
    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      include: {
        user: {
          select: { profession: true, name: true }
        },
        evolutions: {
          orderBy: { date: 'desc' },
          take: 10,
          select: {
            id: true,
            date: true,
            content: true,
          }
        }
      }
    });

    if (!patient) {
      return { success: false, error: "Paciente não encontrado" };
    }

    // Se não houver evoluções, não gerar resumo
    if (patient.evolutions.length === 0) {
      return { success: true, summary: undefined };
    }

    // Preparar contexto das evoluções
    const evolutionsContext = patient.evolutions.map((e, index) => {
      const dateStr = new Date(e.date).toLocaleDateString('pt-BR');
      // Limitar cada evolução a 500 caracteres para não sobrecarregar
      const contentPreview = e.content?.slice(0, 500) || "Sem conteúdo";
      return `[Evolução ${index + 1} - ${dateStr}]:\n${contentPreview}`;
    }).join("\n\n---\n\n");

    const profession = patient.user?.profession || "Profissional de Saúde";
    const patientName = patient.name;
    const numEvolutions = patient.evolutions.length;

    // Calcular tempo de tratamento
    const firstEvolution = patient.evolutions[patient.evolutions.length - 1];
    const lastEvolution = patient.evolutions[0];
    const daysDiff = Math.ceil(
      (new Date(lastEvolution.date).getTime() - new Date(firstEvolution.date).getTime()) / (1000 * 60 * 60 * 24)
    );
    const treatmentDuration = daysDiff <= 0 ? "1 dia" : 
      daysDiff < 7 ? `${daysDiff} dias` :
      daysDiff < 30 ? `${Math.ceil(daysDiff / 7)} semanas` :
      `${Math.ceil(daysDiff / 30)} meses`;

    // Prompt para a IA
    const prompt = `Atue como um ${profession}. Analise o histórico das últimas ${numEvolutions} evoluções do paciente ${patientName}.

HISTÓRICO DE EVOLUÇÕES:
${evolutionsContext}

TAREFA:
1. Gere um RESUMO CLÍNICO ATUALIZADO em um parágrafo (máximo 50 palavras) focado em:
   - Tempo de tratamento: ${treatmentDuration}
   - Diagnóstico principal
   - Progresso recente (melhora de dor, ganho de amplitude, mudança de humor, etc.)

2. Se houver dados numéricos claros nas evoluções (como EVA/dor, peso, amplitude, percentuais), extraia em um JSON separado.

FORMATO DE RESPOSTA (exatamente assim):
RESUMO: [seu resumo aqui]
METRICAS: {"eva": [valores], "peso": [valores], ...} ou METRICAS: null se não houver dados numéricos

Seja objetivo e profissional. Não invente dados que não estejam nas evoluções.`;

    // Chamar Gemini
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("[updatePatientSummary] GEMINI_API_KEY não configurada");
      return { success: false, error: "API Key não configurada" };
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const result = await model.generateContent(prompt);
    const response = result.response.text();

    // Extrair resumo e métricas da resposta
    let summary = "";
    let metrics: PatientMetrics | undefined;

    // Extrair RESUMO (usando [\s\S] em vez do flag 's' para compatibilidade)
    const summaryMatch = response.match(/RESUMO:\s*([\s\S]+?)(?=METRICAS:|$)/);
    if (summaryMatch) {
      summary = summaryMatch[1].trim();
    }

    // Extrair METRICAS
    const metricsMatch = response.match(/METRICAS:\s*(\{[\s\S]+?\})/);
    if (metricsMatch) {
      try {
        const parsed = JSON.parse(metricsMatch[1]);
        if (parsed && typeof parsed === 'object') {
          metrics = parsed as PatientMetrics;
        }
      } catch {
        // Métricas inválidas, ignorar
        console.warn("[updatePatientSummary] Falha ao parsear métricas");
      }
    }

    // Atualizar paciente no banco
    await prisma.patient.update({
      where: { id: patientId },
      data: {
        clinicalSummary: summary || null,
        metrics: metrics ? JSON.parse(JSON.stringify(metrics)) : null,
        lastVisit: lastEvolution.date,
      }
    });

    console.log(`✅ [updatePatientSummary] Resumo atualizado para ${patientName}`);

    return {
      success: true,
      summary,
      metrics,
    };
  } catch (error) {
    console.error("❌ [updatePatientSummary] Erro:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao atualizar resumo",
    };
  }
}

// ========== BUSCAR DETALHES COMPLETOS DO PACIENTE ==========

export interface PatientDetails {
  id: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  history: string | null;
  clinicalSummary: string | null;
  metrics: PatientMetrics | null;
  lastVisit: Date | null;
  createdAt: Date;
  evolutionCount: number;
  evolutions: {
    id: string;
    date: Date;
    content: string | null;
    pdfUrl: string | null;
  }[];
}

export interface GetPatientDetailsResult {
  success: boolean;
  patient?: PatientDetails;
  error?: string;
}

export async function getPatientDetails(patientId: string): Promise<GetPatientDetailsResult> {
  try {
    const dbUser = await getAuthenticatedUser();

    if (!dbUser) {
      return { success: false, error: "Usuário não autenticado" };
    }

    const patient = await prisma.patient.findFirst({
      where: {
        id: patientId,
        userId: dbUser.id, // Segurança: só pode ver seus próprios pacientes
      },
      include: {
        evolutions: {
          orderBy: { date: 'desc' },
          select: {
            id: true,
            date: true,
            content: true,
            pdfUrl: true,
          }
        },
        _count: {
          select: { evolutions: true }
        }
      }
    });

    if (!patient) {
      return { success: false, error: "Paciente não encontrado ou acesso negado" };
    }

    return {
      success: true,
      patient: {
        id: patient.id,
        name: patient.name,
        age: patient.age,
        diagnosis: patient.diagnosis,
        history: patient.history,
        clinicalSummary: patient.clinicalSummary,
        metrics: patient.metrics as PatientMetrics | null,
        lastVisit: patient.lastVisit,
        createdAt: patient.createdAt,
        evolutionCount: patient._count.evolutions,
        evolutions: patient.evolutions,
      }
    };
  } catch (error) {
    console.error("Erro ao buscar detalhes do paciente:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao carregar paciente",
    };
  }
}

