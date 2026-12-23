/**
 * Exclusão da conta B2C do paciente — LGPD art. 18, VI (direito de eliminação).
 *
 * Política decidida (P2.3):
 *  1. Apaga TODOS os dados do Mapa de Saúde do paciente (perfis, consultas,
 *     relatos, tarefas, check-ins, cronograma, compartilhamentos, consentimentos,
 *     chat do mapa, marcações da vitrine, calendário Google B2C).
 *  2. Anonimiza a ficha `Patient` que puder servir ao lado profissional
 *     (preserva marcações, vendas e financeiro — obrigação legal/fiscal do
 *     profissional). O nome vira "Paciente excluído" e os identificadores
 *     diretos (e-mail, telefone, CPF, nascimento, filiação, authUserId) saem.
 *  3. Remove o usuário no Supabase Auth (libera o e-mail para novo cadastro).
 *  4. Registra a operação em `HealthDataAuditLog` (art. 37) — sem dado clínico.
 *
 * NÃO remove o `Patient` (ficha B2B) nem o histórico clínico do profissional —
 * regra de guarda de prontuário (art. 16, I).
 */
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase-server";
import { logger } from "@/lib/logger";
import { logHealthAudit } from "@/lib/b2c/health-audit";

export type B2cAccountDeletionResult =
  | { ok: true; anonymizedPatientId: string; deletedProfiles: number }
  | { ok: false; error: string; status?: number };

/**
 * Dependências injetáveis para testes (sem banco/Supabase). Default: real.
 */
export type AccountDeletionDeps = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prismaClient?: any;
  deleteAuthUser?: (authUserId: string) => Promise<{ error: { message: string } | null }>;
  audit?: (input: {
    patientId: string;
    healthProfileId?: string | null;
    action: string;
    success?: boolean;
    metadata?: Record<string, unknown>;
  }) => Promise<void>;
};

const ANON_NAME = "Paciente excluído";

/**
 * Executa a exclusão a partir do `authUserId` (Supabase Auth) do paciente.
 * Idempotente: se a conta já foi anonimizada, devolve erro claro em vez de
 * apagar de novo.
 */
export async function deleteB2cPatientAccount(
  authUserId: string,
  deps: AccountDeletionDeps = {},
): Promise<B2cAccountDeletionResult> {
  if (!authUserId) {
    return { ok: false, error: "Sessão inválida.", status: 401 };
  }

  const db = deps.prismaClient ?? prisma;

  const patient = await db.patient.findUnique({
    where: { authUserId },
    select: { id: true, name: true },
  });
  if (!patient) {
    return { ok: false, error: "Conta de paciente não encontrada.", status: 404 };
  }

  // Perfis cujo titular é esta conta (os que serão eliminados).
  const ownedProfiles = await db.healthProfile.findMany({
    where: { patientId: patient.id },
    select: { id: true },
  });
  const profileIds: string[] = ownedProfiles.map((row: { id: string }) => row.id);

  try {
    await db.$transaction(async (tx: typeof db) => {
      // 1. Dados do Mapa de Saúde: perfis do titular (cascade nos filhos).
      if (profileIds.length > 0) {
        await tx.healthProfile.deleteMany({ where: { id: { in: profileIds } } });
      }

      // Vínculos do paciente como cuidador em perfis de OUTROS titulares:
      // sai a participação, o perfil do outro titular permanece.
      await tx.healthProfileMember.deleteMany({
        where: { memberPatientId: patient.id },
      });

      // 2. Consentimentos e dados B2C presos ao Patient.
      await tx.patientConsent.deleteMany({ where: { patientId: patient.id } });
      await tx.showcaseInquiry.deleteMany({ where: { patientId: patient.id } });
      await tx.showcaseMessage.deleteMany({ where: { patientId: patient.id } });
      await tx.patientGoogleCalendarAccount.deleteMany({
        where: { patientId: patient.id },
      });
      // 3. Anonimiza a ficha B2B que preserva marcações/financeiro.
      await tx.patient.update({
        where: { id: patient.id },
        data: {
          name: ANON_NAME,
          email: null,
          phone: null,
          cpf: null,
          payerCpf: null,
          fatherName: null,
          motherName: null,
          companionName: null,
          companionPhone: null,
          dateOfBirth: null,
          age: null,
          authUserId: null,
          agendaOnly: false,
        },
      });
    });
  } catch (error) {
    logger.error("b2c-account-deletion: falha ao apagar dados do paciente", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, error: "Não foi possível excluir a conta. Tente novamente.", status: 500 };
  }

  // 4. Remove do Supabase Auth (libera o e-mail). Best-effort: o dado já saiu
  //    do Prisma; se o Auth falhar, registramos para não travar o usuário.
  let authDeleted = true;
  try {
    if (deps.deleteAuthUser) {
      const { error } = await deps.deleteAuthUser(authUserId);
      if (error) {
        authDeleted = false;
        logger.warn("b2c-account-deletion: falha ao remover usuário do Auth", {
          error: error.message,
        });
      }
    } else {
      const supabaseAdmin = createSupabaseAdminClient();
      const { error } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
      if (error) {
        authDeleted = false;
        logger.warn("b2c-account-deletion: falha ao remover usuário do Auth", {
          error: error.message,
        });
      }
    }
  } catch (error) {
    authDeleted = false;
    logger.warn("b2c-account-deletion: exceção ao remover usuário do Auth", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const audit = deps.audit ?? logHealthAudit;
  await audit({
    patientId: patient.id,
    healthProfileId: null,
    action: "ACCOUNT_DELETE",
    success: true,
    metadata: {
      deletedProfiles: profileIds.length,
      authDeleted,
    },
  });

  return {
    ok: true,
    anonymizedPatientId: patient.id,
    deletedProfiles: profileIds.length,
  };
}
