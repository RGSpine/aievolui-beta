/**
 * Trilha de auditoria de ações do titular (LGPD art. 37 / art. 18).
 *
 * Só metadados não sensíveis: quem (patientId), qual perfil, o que (ação),
 * sucesso/falha e contagens. NUNCA guarda texto clínico, áudio ou documentos.
 *
 * Best-effort: uma falha ao gravar o log não pode derrubar a ação principal —
 * registra via logger e segue.
 */
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

export type HealthAuditAction =
  | "DATA_EXPORT"
  | "PROFILE_DELETE"
  | "ACCOUNT_DELETE"
  | "CONSENT_GRANT"
  | "CONSENT_REVOKE"
  | "SHARE_PROFESSIONAL"
  | "CHAT_CLEAR";

export type HealthAuditInput = {
  patientId: string;
  healthProfileId?: string | null;
  action: HealthAuditAction;
  success?: boolean;
  reason?: string | null;
  metadata?: Record<string, unknown>;
};

/**
 * Permite injetar a gravação em testes (sem Prisma). Default: Prisma real.
 */
export type HealthAuditDeps = {
  create?: (data: {
    patientId: string;
    healthProfileId: string | null;
    action: string;
    success: boolean;
    reason: string | null;
    metadata: unknown;
  }) => Promise<unknown>;
};

export async function logHealthAudit(
  input: HealthAuditInput,
  deps: HealthAuditDeps = {},
): Promise<void> {
  try {
    const data = {
      patientId: input.patientId,
      healthProfileId: input.healthProfileId ?? null,
      action: input.action,
      success: input.success ?? true,
      reason: input.reason?.slice(0, 300) ?? null,
      metadata: (input.metadata ?? undefined) as never,
    };
    if (deps.create) {
      await deps.create(data);
    } else {
      await prisma.healthDataAuditLog.create({ data });
    }
  } catch (error) {
    logger.warn("health-audit: falha ao gravar trilha", {
      action: input.action,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
