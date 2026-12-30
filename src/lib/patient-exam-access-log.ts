import "server-only";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

/**
 * Trilha de auditoria de acesso a exames/documentos (LGPD art. 37 e art. 46).
 *
 * Registra QUEM acessou (profissional ou paciente), QUAL exame/arquivo e QUANDO.
 * Nunca guarda conteúdo clínico nem URL assinada.
 *
 * Best-effort: falha ao gravar auditoria não pode derrubar a entrega do exame
 * ao usuário já autorizado — erros vão para o logger.
 */

export type PatientExamAccessContext = "exam_file" | "document_share";

export function clientIpFromRequest(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : null;
}

export async function logPatientExamAccess(input: {
  examId: string;
  patientId: string;
  storagePath?: string | null;
  actorUserId?: string | null;
  actorTenantId?: string | null;
  actorAuthUserId?: string | null;
  context: PatientExamAccessContext;
  download?: boolean;
  request?: NextRequest;
}): Promise<void> {
  try {
    await prisma.patientExamAccessLog.create({
      data: {
        examId: input.examId,
        patientId: input.patientId,
        storagePath: input.storagePath?.slice(0, 512) ?? null,
        actorUserId: input.actorUserId ?? null,
        actorTenantId: input.actorTenantId ?? null,
        actorAuthUserId: input.actorAuthUserId ?? null,
        context: input.context,
        download: input.download === true,
        ipAddress: input.request ? clientIpFromRequest(input.request) : null,
        userAgent: input.request?.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    });
  } catch (error) {
    logger.warn("patient-exam-access-log: falha ao gravar auditoria", {
      examId: input.examId,
      context: input.context,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
