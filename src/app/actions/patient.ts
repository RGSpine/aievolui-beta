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

    // Criar paciente no banco
    const patient = await prisma.patient.create({
      data: {
        nome: data.nome.trim(),
        idade: data.idade?.trim() || null,
        diagnostico: data.diagnostico?.trim() || null,
        historico: data.historico?.trim() || null,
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

