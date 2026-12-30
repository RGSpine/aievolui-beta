import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Retenção e revisão da trilha de auditoria `PatientExamAccessLog`
 * (LGPD art. 37 e art. 46).
 *
 * - Retenção padrão: 5 anos (1825 dias) — alinhado à prescrição quinquenal da
 *   documentação médica (CFM) e à guarda mínima de registros de saúde. Pode ser
 *   ajustada por `PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS` (nunca abaixo de 365).
 * - A visibilidade do log não é alterada; apenas registros mais antigos que a
 *   janela são removidos pela rotina de retenção.
 */

export const DEFAULT_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS = 1825;
export const MIN_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS = 365;

export function resolveRetentionDays(envValue: string | undefined = process.env.PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS): number {
  const parsed = Number(envValue);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS;
  }
  return Math.max(MIN_PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS, Math.floor(parsed));
}

export function retentionCutoff(now: Date = new Date(), days: number = resolveRetentionDays()): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export type RetentionPurgeResult = {
  dryRun: boolean;
  retentionDays: number;
  cutoff: string;
  matched: number;
  deleted: number;
};

export async function purgeExpiredPatientExamAccessLogs(options?: {
  now?: Date;
  retentionDays?: number;
  dryRun?: boolean;
}): Promise<RetentionPurgeResult> {
  const dryRun = options?.dryRun === true;
  const retentionDays = options?.retentionDays ?? resolveRetentionDays();
  const cutoff = retentionCutoff(options?.now ?? new Date(), retentionDays);

  const where = { createdAt: { lt: cutoff } } as const;

  const matched = await prisma.patientExamAccessLog.count({ where });
  let deleted = 0;
  if (!dryRun && matched > 0) {
    const result = await prisma.patientExamAccessLog.deleteMany({ where });
    deleted = result.count;
  }

  return {
    dryRun,
    retentionDays,
    cutoff: cutoff.toISOString(),
    matched,
    deleted,
  };
}

export type AccessAnomaly = {
  actorKey: string;
  actorUserId: string | null;
  actorAuthUserId: string | null;
  context: string;
  accessCount: number;
  distinctExams: number;
  windowStart: string;
  windowMinutes: number;
};

/**
 * Detecta acessos anômalos: uma mesma identidade acessando exames em volume
 * incomum dentro da janela. Sinaliza para revisão humana (não bloqueia).
 */
export async function detectPatientExamAccessAnomalies(options?: {
  now?: Date;
  windowMinutes?: number;
  threshold?: number;
}): Promise<AccessAnomaly[]> {
  const windowMinutes = options?.windowMinutes ?? 60;
  const threshold = options?.threshold ?? 20;
  const now = options?.now ?? new Date();
  const windowStart = new Date(now.getTime() - windowMinutes * 60 * 1000);

  const rows = await prisma.patientExamAccessLog.groupBy({
    by: ["actorUserId", "actorAuthUserId", "context"],
    where: { createdAt: { gte: windowStart } },
    _count: { _all: true },
    _min: { createdAt: true },
  });

  const anomalies: AccessAnomaly[] = [];
  for (const row of rows) {
    const accessCount = row._count._all;
    if (accessCount < threshold) continue;
    const actorKey =
      row.actorUserId ?? row.actorAuthUserId ?? `unknown:${row.context}`;
    anomalies.push({
      actorKey,
      actorUserId: row.actorUserId ?? null,
      actorAuthUserId: row.actorAuthUserId ?? null,
      context: row.context,
      accessCount,
      distinctExams: 0,
      windowStart: windowStart.toISOString(),
      windowMinutes,
    });
  }

  return anomalies.sort((a, b) => b.accessCount - a.accessCount).slice(0, 50);
}
