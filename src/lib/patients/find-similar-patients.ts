import { prisma } from "@/lib/prisma";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import {
  matchSimilarPatients,
  type SimilarPatientCandidate,
} from "@/lib/similar-patient-match";
import { isStarterOrAbove } from "@/lib/plan-limits";
import type { PatientAccessScope } from "@/lib/intra-user/patient-access";
import { scopedPatientWhereOrEmpty } from "@/lib/intra-user/patient-scope";

export type FindSimilarPatientsCoreResult =
  | { success: true; similarPatients: SimilarPatientCandidate[] }
  | { success: false; error: string };

/**
 * Homônimos / nomes parecidos no escopo do profissional (Starter+).
 * Plano Básico devolve lista vazia (sem erro).
 */
export async function findSimilarPatientsForUser(params: {
  userId: string;
  email: string | null;
  plan: string | null;
  isInfluencer: boolean;
  patientName: string;
  scope: PatientAccessScope | null;
}): Promise<FindSimilarPatientsCoreResult> {
  const trimmed = params.patientName.trim();
  if (trimmed.length < 2) {
    return { success: true, similarPatients: [] };
  }

  if (!isStarterOrAbove(params.plan, params.email, params.isInfluencer)) {
    return { success: true, similarPatients: [] };
  }

  const patients = await prisma.patient.findMany({
    where: {
      ...scopedPatientWhereOrEmpty(params.userId, params.scope),
      ...clinicalPatientWhere,
    },
    select: {
      id: true,
      name: true,
      age: true,
      diagnosis: true,
      _count: { select: { evolutions: true } },
    },
  });

  const similarPatients = matchSimilarPatients(
    trimmed,
    patients.map((p) => ({
      id: p.id,
      name: p.name,
      age: p.age,
      diagnosis: p.diagnosis,
      evolutionCount: p._count.evolutions,
    })),
  );

  return { success: true, similarPatients };
}
