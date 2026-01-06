"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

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

    // Criar paciente no banco usando os campos corretos do schema
    // Mapeamento: formulário (português) -> schema (inglês)
    // APP SEM LOGIN: Não requer userId
    const patient = await prisma.patient.create({
      data: {
        name: data.nome.trim(), // input 'nome' -> schema 'name'
        age: data.idade?.trim() || null, // input 'idade' -> schema 'age'
        diagnosis: data.diagnostico?.trim() || null, // input 'diagnostico' -> schema 'diagnosis'
        history: data.historico?.trim() || null, // input 'historico' -> schema 'history'
        userId: null, // APP SEM LOGIN: pacientes não precisam estar vinculados a usuário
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

