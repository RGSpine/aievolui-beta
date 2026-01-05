"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export interface CreatePatientInput {
  nome: string;
  idade?: string;
  userId?: string; // Opcional para compatibilidade com MVP sem auth obrigatória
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

    // userId é obrigatório no schema, mas como o MVP não exige auth,
    // vamos usar um valor padrão se não fornecido
    // Em produção, isso deve ser obrigatório
    if (!data.userId) {
      return {
        success: false,
        error: "userId é obrigatório para criar paciente",
      };
    }

    // Criar paciente no banco usando os campos corretos do schema (name, age)
    const patient = await prisma.patient.create({
      data: {
        name: data.nome.trim(), // Schema usa 'name', não 'nome'
        age: data.idade?.trim() || null, // Schema usa 'age', não 'idade'
        userId: data.userId,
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

