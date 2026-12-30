"use server";

/**
 * Direitos do titular (LGPD art. 18) no Mapa de Saúde B2C:
 * - `exportMyHealthData`: portabilidade — devolve JSON do perfil selecionado.
 * - `deleteMyHealthSubProfile`: eliminação de um perfil dependente (não do titular).
 *
 * Ambas registram a operação em `HealthDataAuditLog` (art. 37). Nenhuma grava
 * conteúdo clínico na trilha — só quem pediu, qual perfil e o resultado.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { firstZodError } from "@/lib/marketplace/schemas";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { resolveProfileAccess } from "@/lib/b2c/profile-access";
import {
  deleteHealthProfileCascade,
  exportHealthProfile,
  type HealthProfileExport,
} from "@/lib/b2c/data-subject";
import {
  canExportProfile,
  EXPORT_OWNER_ONLY_ERROR,
} from "@/lib/b2c/export-guard";
import { deleteB2cPatientAccount } from "@/lib/b2c/account-deletion";
import {
  isAccountDeleteConfirmed,
  normalizeAccountEmailEmail,
} from "@/lib/b2c/account-delete-guard";
import { logHealthAudit } from "@/lib/b2c/health-audit";
import { enforceRateLimit, ACCOUNT_DELETE_RATE_LIMIT } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const targetSchema = z.object({
  healthProfileId: z.string().min(1).max(64).optional(),
});

export type ExportMyHealthDataResult =
  | { success: true; data: HealthProfileExport }
  | { success: false; error: string };

export async function exportMyHealthData(
  raw?: unknown,
): Promise<ExportMyHealthDataResult> {
  const parsed = targetSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
    scope: "VIEW",
  });
  if (!auth.ok) return { success: false, error: auth.error };

  // Portabilidade (LGPD art. 18) é direito do TITULAR. Um membro com VIEW
  // (cuidador/observador) não exporta o perfil compartilhado de outra pessoa.
  const access = await resolveProfileAccess(
    auth.ctx.patientId,
    auth.ctx.healthProfileId,
  );
  if (!canExportProfile(access)) {
    return { success: false, error: EXPORT_OWNER_ONLY_ERROR };
  }

  const data = await exportHealthProfile(auth.ctx.healthProfileId);
  if (!data) {
    return { success: false, error: "Perfil não encontrado." };
  }

  await logHealthAudit({
    patientId: auth.ctx.patientId,
    healthProfileId: auth.ctx.healthProfileId,
    action: "DATA_EXPORT",
    success: true,
    metadata: {
      consultations: data.consultations.length,
      tasks: data.tasks.length,
      journalEntries: data.journalEntries.length,
      dailyChecks: data.dailyChecks.length,
      careSchedule: data.careSchedule.length,
    },
  });

  return { success: true, data };
}

export type DeleteMyHealthSubProfileResult =
  | { success: true; deletedProfileId: string }
  | { success: false; error: string };

export async function deleteMyHealthSubProfile(
  raw: unknown,
): Promise<DeleteMyHealthSubProfileResult> {
  const parsed = z
    .object({ healthProfileId: z.string().min(1).max(64) })
    .safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
    scope: "MANAGE_MEMBERS",
  });
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const result = await deleteHealthProfileCascade(auth.ctx.healthProfileId);
  await logHealthAudit({
    patientId: auth.ctx.patientId,
    healthProfileId: auth.ctx.healthProfileId,
    action: "PROFILE_DELETE",
    success: result.ok,
    reason: result.ok ? null : result.error,
  });

  if (!result.ok) return { success: false, error: result.error };

  revalidatePath("/mapa-saude", "layout");
  return { success: true, deletedProfileId: result.deletedProfileId };
}

export type DeleteMyB2cAccountResult =
  | { success: true }
  | { success: false; error: string };

/**
 * Exclusão da conta B2C do paciente (LGPD art. 18, VI).
 *
 * Exige o e-mail da conta digitado como confirmação. Apaga os dados do Mapa de
 * Saúde, anonimiza a ficha B2B (preserva marcações/financeiro do profissional)
 * e remove o usuário no Supabase Auth.
 */
export async function deleteMyB2cAccount(
  raw: unknown,
): Promise<DeleteMyB2cAccountResult> {
  const parsed = z
    .object({ confirmEmail: z.string().trim().min(3).max(320) })
    .safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const auth = await requireB2cPatientContext();
  if (!auth.ok) return { success: false, error: auth.error };

  const rl = await enforceRateLimit(
    `account-delete:${auth.ctx.patientId}`,
    ACCOUNT_DELETE_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return {
      success: false,
      error: `Muitas tentativas. Tente novamente em ${rl.resetIn}s.`,
    };
  }

  const accountEmail = normalizeAccountEmailEmail(auth.ctx.email);
  if (!accountEmail) {
    return {
      success: false,
      error: "Conta sem e-mail vinculado. Fale com o suporte.",
    };
  }
  if (!isAccountDeleteConfirmed(parsed.data.confirmEmail, accountEmail)) {
    return {
      success: false,
      error: "O e-mail informado não confere com o e-mail da conta.",
    };
  }

  const res = await deleteB2cPatientAccount(auth.ctx.authUserId);
  if (!res.ok) {
    return { success: false, error: res.error };
  }

  // Encerra a sessão no cliente e limpa cookies de perfil ativo.
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // best-effort — o usuário do Auth já foi removido; a sessão expira sozinha.
  }

  revalidatePath("/mapa-saude", "layout");
  return { success: true };
}
