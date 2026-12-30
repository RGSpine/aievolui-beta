import "server-only";
import { prisma } from "@/lib/prisma";
import { getPatientAccessScope } from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import { canAccessPatientDocumentsTab } from "@/lib/plan-limits";

/**
 * Autorização de acesso a um exame/documento do paciente (LGPD art. 46).
 *
 * Dois caminhos, fail-closed:
 *   1) Paciente titular (B2C): `Patient.authUserId === authUserId`.
 *   2) Profissional do tenant: plano de documentos + perfil Intra User ativo
 *      → só exames de pacientes dentro do escopo do tenant/MEMBER.
 *
 * O `examId` vem do cliente, mas é sempre refiltrado pelo escopo do banco —
 * nunca confiamos no ID para decidir acesso.
 */

export type AuthorizableExam = {
  id: string;
  patientId: string;
  title: string | null;
  fileType: string;
  storagePath: string | null;
};

export type ExamActor =
  | { kind: "professional"; actorUserId: string; actorTenantId: string }
  | { kind: "patient"; actorAuthUserId: string };

export type AuthorizedExam = { exam: AuthorizableExam; actor: ExamActor };

export const EXAM_AUTH_SELECT = {
  id: true,
  patientId: true,
  title: true,
  fileType: true,
  storagePath: true,
} as const;

export type ExamSession = {
  authUserId: string;
  dbUserId: string;
  email: string | null;
  plan: string | null;
  isInfluencer: boolean;
};

export async function authorizeExamAccess(
  session: ExamSession,
  examId: string,
): Promise<AuthorizedExam | null> {
  // Caminho A — paciente titular (B2C).
  const ownExam = await prisma.patientExam.findFirst({
    where: {
      id: examId,
      patient: { authUserId: session.authUserId },
    },
    select: EXAM_AUTH_SELECT,
  });
  if (ownExam) {
    return {
      exam: ownExam,
      actor: { kind: "patient", actorAuthUserId: session.authUserId },
    };
  }

  // Caminho B — profissional do tenant (mesmas regras da Pasta de Exames).
  if (!canAccessPatientDocumentsTab(session.plan, session.email, session.isInfluencer)) {
    return null;
  }

  const scope = await getPatientAccessScope();
  if (!scope || scope.denied) {
    return null;
  }

  const exam = await prisma.patientExam.findFirst({
    where: {
      id: examId,
      patient: {
        ...clinicalPatientWhere,
        ...buildPatientScopeWhere({
          tenantId: session.dbUserId,
          activeIntraUser: scope.activeIntraUser,
        }),
      },
    },
    select: EXAM_AUTH_SELECT,
  });
  if (!exam) return null;

  return {
    exam,
    actor: {
      kind: "professional",
      actorUserId: session.dbUserId,
      actorTenantId: session.dbUserId,
    },
  };
}
