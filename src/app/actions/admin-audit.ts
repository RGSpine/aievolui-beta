"use server";

/**
 * Consulta da trilha de auditoria LGPD (`HealthDataAuditLog`) — art. 37.
 *
 * Restrita a administradores (`role = ADMIN` ou e-mail do owner da plataforma),
 * mesma regra do layout `/admin`. Devolve só metadados não sensíveis (quem, ação,
 * perfil, sucesso/falha, data, contagens). Nunca expõe conteúdo clínico — ele
 * não é gravado na trilha.
 */
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { Role } from "@prisma/client";
import { hasAdminRole, isPlatformOwnerEmail, resolveSessionEmail } from "@/lib/plan-limits";
import { z } from "zod";
import { firstZodError } from "@/lib/marketplace/schemas";

export type HealthAuditLogRow = {
  id: string;
  patientId: string;
  healthProfileId: string | null;
  action: string;
  success: boolean;
  reason: string | null;
  metadata: unknown;
  createdAt: string;
};

export type ListHealthAuditLogResult =
  | {
      success: true;
      rows: HealthAuditLogRow[];
      total: number;
      page: number;
      pageSize: number;
    }
  | { success: false; error: string };

const querySchema = z.object({
  action: z.string().trim().max(48).optional(),
  patientId: z.string().trim().max(64).optional(),
  onlyFailures: z.boolean().optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
});

async function isCurrentUserAdmin(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();
  if (error || !authUser) return false;
  if (isPlatformOwnerEmail(authUser.email)) return true;

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { role: true, isBlocked: true, email: true },
  });
  if (!dbUser || dbUser.isBlocked) return false;
  return hasAdminRole(dbUser.role, resolveSessionEmail(authUser.email, dbUser.email));
}

export async function listHealthAuditLog(
  raw?: unknown,
): Promise<ListHealthAuditLogResult> {
  if (!(await isCurrentUserAdmin())) {
    return { success: false, error: "Acesso restrito a administradores." };
  }

  const parsed = querySchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const page = parsed.data.page ?? 1;
  const pageSize = parsed.data.pageSize ?? 50;
  const where = {
    ...(parsed.data.action ? { action: parsed.data.action } : {}),
    ...(parsed.data.patientId ? { patientId: parsed.data.patientId } : {}),
    ...(parsed.data.onlyFailures ? { success: false } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.healthDataAuditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        patientId: true,
        healthProfileId: true,
        action: true,
        success: true,
        reason: true,
        metadata: true,
        createdAt: true,
      },
    }),
    prisma.healthDataAuditLog.count({ where }),
  ]);

  return {
    success: true,
    rows: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  };
}
