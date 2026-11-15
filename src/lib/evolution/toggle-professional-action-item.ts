import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  professionalActionsStoredSchema,
  type ProfessionalActionsStored,
} from "@/lib/evolution-artifacts";
import type { PatientAccessScope } from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";

export const toggleProfessionalActionItemSchema = z.object({
  patientId: z.string().min(1, "patientId obrigatório"),
  itemIndex: z.number().int().min(0),
});

export type ToggleProfessionalActionResult =
  | { success: true; items: ProfessionalActionsStored["items"] }
  | { success: false; error: string };

/**
 * Alterna `completed` de um ponto de ação na evolução mais recente do paciente.
 * Escopo Intra User obrigatório (fail-closed se denied).
 */
export async function toggleProfessionalActionItemInScope(
  scope: PatientAccessScope,
  patientId: string,
  itemIndex: number,
): Promise<ToggleProfessionalActionResult> {
  const parsed = toggleProfessionalActionItemSchema.safeParse({ patientId, itemIndex });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    };
  }

  if (scope.denied || !scope.activeIntraUser) {
    return { success: false, error: "Selecione o perfil profissional para continuar." };
  }

  const evo = await prisma.evolution.findFirst({
    where: {
      patientId: parsed.data.patientId,
      patient: buildPatientScopeWhere(scope),
    },
    orderBy: { date: "desc" },
    select: { id: true, professionalActions: true },
  });

  if (!evo) {
    return { success: false, error: "Evolução não encontrada ou acesso negado" };
  }

  const profParsed = professionalActionsStoredSchema.safeParse(evo.professionalActions);
  if (!profParsed.success) {
    return { success: false, error: "Dados de ações do profissional inválidos" };
  }

  const items = profParsed.data.items;
  if (parsed.data.itemIndex >= items.length) {
    return { success: false, error: "Índice de ação inválido" };
  }

  const nextItems = items.map((item, i) =>
    i === parsed.data.itemIndex ? { ...item, completed: !item.completed } : item,
  );

  const nextStored = professionalActionsStoredSchema.safeParse({
    ...profParsed.data,
    items: nextItems,
  });
  if (!nextStored.success) {
    return { success: false, error: "Não foi possível validar os dados atualizados" };
  }

  const asJson = JSON.parse(JSON.stringify(nextStored.data)) as object;
  await prisma.evolution.update({
    where: { id: evo.id },
    data: { professionalActions: asJson },
  });

  return { success: true, items: nextStored.data.items };
}
