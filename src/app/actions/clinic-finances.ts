"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  PatientServicePurchaseType,
  PatientServiceSessionStatus,
  FinancialTransactionKind,
  FinancialTransactionMethod,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sanitizeText } from "@/lib/sanitize";
import { splitCentsAcrossParts } from "@/lib/finance/split-cents";
import { consumeSessionManually } from "@/lib/finance/reconcile-session";

async function getAuthenticatedUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { id: true },
  });

  return dbUser?.id ?? null;
}

export type ClinicFinanceActionResult<T = unknown> =
  | { success: true; data?: T }
  | { success: false; error: string };

async function assertPatientOwnedByProfessional(patientId: string, professionalUserId: string) {
  const p = await prisma.patient.findFirst({
    where: { id: patientId, userId: professionalUserId },
    select: { id: true },
  });
  if (!p) {
    return { ok: false as const, error: "Paciente não encontrado ou sem permissão." };
  }
  return { ok: true as const };
}

const upsertServiceSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4000).optional(),
  defaultPriceCents: z.coerce.number().int().min(0).max(100_000_000),
  active: z.boolean().optional(),
});

export async function upsertProfessionalService(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const parsed = upsertServiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const { id, name, description, defaultPriceCents, active } = parsed.data;

  if (id) {
    const existing = await prisma.professionalService.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Serviço não encontrado." };
    }
    await prisma.professionalService.update({
      where: { id },
      data: {
        name,
        description: description ? sanitizeText(description) : null,
        defaultPriceCents,
        ...(active !== undefined ? { active } : {}),
      },
    });
    revalidatePath("/dashboard/finances");
    return { success: true, data: { id } };
  }

  const row = await prisma.professionalService.create({
    data: {
      userId,
      name: sanitizeText(name),
      description: description ? sanitizeText(description) : null,
      defaultPriceCents,
      active: active ?? true,
    },
    select: { id: true },
  });
  revalidatePath("/dashboard/finances");
  return { success: true, data: { id: row.id } };
}

export async function listProfessionalServices(): Promise<
  ClinicFinanceActionResult<
    Array<{
      id: string;
      name: string;
      description: string | null;
      defaultPriceCents: number;
      active: boolean;
    }>
  >
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const rows = await prisma.professionalService.findMany({
    where: { userId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      defaultPriceCents: true,
      active: true,
    },
  });
  return { success: true, data: rows };
}

const createPurchaseSchema = z
  .object({
    patientId: z.string().min(1),
    professionalServiceId: z.string().min(1),
    type: z.enum(["SINGLE", "PACKAGE"]),
    agreedPriceCents: z.coerce.number().int().min(0).max(500_000_000),
    sessionCountTotal: z.coerce.number().int().optional(),
    notes: z.string().max(4000).optional(),
    registerIncomePayment: z.boolean().optional(),
    paymentMethod: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]).optional(),
    paymentOccurredAt: z.coerce.date().optional(),
    paymentDescription: z.string().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "SINGLE" && data.sessionCountTotal !== undefined && data.sessionCountTotal !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Consulta única usa 1 sessão.",
      });
    }
    if (
      data.type === "PACKAGE" &&
      (!data.sessionCountTotal || data.sessionCountTotal < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pacote precisa de ao menos 2 sessões.",
      });
    }
  });

export async function createPatientPurchase(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ purchaseId: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const parsed = createPurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }

  const {
    patientId,
    professionalServiceId,
    type,
    agreedPriceCents,
    sessionCountTotal,
    notes,
    registerIncomePayment,
    paymentMethod,
    paymentOccurredAt,
    paymentDescription,
  } = parsed.data;

  const own = await assertPatientOwnedByProfessional(patientId, userId);
  if (!own.ok) {
    return { success: false, error: own.error };
  }

  const svc = await prisma.professionalService.findFirst({
    where: { id: professionalServiceId, userId },
    select: { id: true },
  });
  if (!svc) {
    return { success: false, error: "Serviço não encontrado no seu catálogo." };
  }

  const purchaseType =
    type === "SINGLE" ? PatientServicePurchaseType.SINGLE : PatientServicePurchaseType.PACKAGE;
  const sessions = purchaseType === PatientServicePurchaseType.SINGLE ? 1 : (sessionCountTotal as number);

  const allocation = splitCentsAcrossParts(agreedPriceCents, sessions);

  try {
    const purchaseId = await prisma.$transaction(async (tx) => {
      const purchase = await tx.patientServicePurchase.create({
        data: {
          professionalUserId: userId,
          patientId,
          professionalServiceId,
          type: purchaseType,
          sessionCountTotal: sessions,
          agreedPriceCents,
          notes: notes ? sanitizeText(notes) : null,
        },
        select: { id: true },
      });

      for (let seq = 0; seq < sessions; seq++) {
        await tx.patientServiceSession.create({
          data: {
            purchaseId: purchase.id,
            sequence: seq + 1,
            status: PatientServiceSessionStatus.PENDING,
            allocatedPriceCents: allocation[seq] ?? 0,
          },
        });
      }

      if (registerIncomePayment) {
        if (!paymentMethod || !paymentOccurredAt) {
          throw new Error("Pagamento incompleto: informe método e data.");
        }
        await tx.financialTransaction.create({
          data: {
            professionalUserId: userId,
            patientId,
            purchaseId: purchase.id,
            kind: FinancialTransactionKind.INCOME,
            amountCents: agreedPriceCents,
            occurredAt: paymentOccurredAt,
            method: paymentMethod as FinancialTransactionMethod,
            description: paymentDescription
              ? sanitizeText(paymentDescription)
              : "Recebimento venda de serviço / pacote",
          },
        });
      }

      return purchase.id;
    });

    revalidatePath("/dashboard/finances");
    revalidatePath(`/dashboard/patients/${patientId}`);
    return { success: true, data: { purchaseId } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao criar compra.";
    return { success: false, error: msg };
  }
}

const createTxSchema = z.object({
  kind: z.enum(["INCOME", "EXPENSE"]),
  amountCents: z.coerce.number().int().min(1).max(500_000_000),
  occurredAt: z.coerce.date(),
  method: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]),
  description: z.string().max(2000).optional(),
  patientId: z.string().min(1).optional(),
  purchaseId: z.string().min(1).optional(),
});

export async function createFinancialTransaction(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const parsed = createTxSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const { kind, amountCents, occurredAt, method, description, patientId, purchaseId } =
    parsed.data;

  if (patientId) {
    const own = await assertPatientOwnedByProfessional(patientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
  }

  if (purchaseId) {
    const p = await prisma.patientServicePurchase.findFirst({
      where: { id: purchaseId, professionalUserId: userId },
      select: { id: true },
    });
    if (!p) {
      return { success: false, error: "Compra não encontrada." };
    }
  }

  const row = await prisma.financialTransaction.create({
    data: {
      professionalUserId: userId,
      kind: kind as FinancialTransactionKind,
      amountCents,
      occurredAt,
      method: method as FinancialTransactionMethod,
      description: description ? sanitizeText(description) : null,
      patientId: patientId ?? null,
      purchaseId: purchaseId ?? null,
    },
    select: { id: true },
  });
  revalidatePath("/dashboard/finances");
  return { success: true, data: { id: row.id } };
}

const listTxSchema = z.object({
  start: z.coerce.date(),
  end: z.coerce.date(),
  patientId: z.string().min(1).optional(),
});

export async function listFinancialTransactions(
  input: unknown,
): Promise<
  ClinicFinanceActionResult<
    Array<{
      id: string;
      kind: FinancialTransactionKind;
      amountCents: number;
      occurredAt: Date;
      method: FinancialTransactionMethod;
      description: string | null;
      patientId: string | null;
      purchaseId: string | null;
    }>
  >
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const parsed = listTxSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const { start, end, patientId } = parsed.data;
  if (end.getTime() <= start.getTime()) {
    return { success: false, error: "Intervalo de datas inválido." };
  }

  if (patientId) {
    const own = await assertPatientOwnedByProfessional(patientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
  }

  const rows = await prisma.financialTransaction.findMany({
    where: {
      professionalUserId: userId,
      occurredAt: { gte: start, lte: end },
      ...(patientId ? { patientId } : {}),
    },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      kind: true,
      amountCents: true,
      occurredAt: true,
      method: true,
      description: true,
      patientId: true,
      purchaseId: true,
    },
  });
  return { success: true, data: rows };
}

export async function summarizeFinancialPeriod(input: unknown): Promise<
  ClinicFinanceActionResult<{
    incomeCents: number;
    expenseCents: number;
    netCents: number;
  }>
> {
  const listed = await listFinancialTransactions(input);
  if (!listed.success) {
    return listed;
  }
  const rows = listed.data ?? [];
  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of rows) {
    if (t.kind === FinancialTransactionKind.INCOME) incomeCents += t.amountCents;
    else expenseCents += t.amountCents;
  }
  return {
    success: true,
    data: {
      incomeCents,
      expenseCents,
      netCents: incomeCents - expenseCents,
    },
  };
}

export async function listPatientPurchases(
  patientIdRaw: unknown,
): Promise<
  ClinicFinanceActionResult<
    Array<{
      purchase: {
        id: string;
        type: PatientServicePurchaseType;
        agreedPriceCents: number;
        purchasedAt: Date;
        notes: string | null;
        serviceName: string;
      };
      pendingCount: number;
      consumedCount: number;
      sessions: Array<{
        id: string;
        sequence: number;
        status: PatientServiceSessionStatus;
        consumedAt: Date | null;
        allocatedPriceCents: number;
      }>;
    }>
  >
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const patientIdParsed = z.string().min(1).safeParse(patientIdRaw);
  if (!patientIdParsed.success) {
    return { success: false, error: "Paciente inválido." };
  }
  const patientId = patientIdParsed.data;
  const own = await assertPatientOwnedByProfessional(patientId, userId);
  if (!own.ok) {
    return { success: false, error: own.error };
  }

  const purchases = await prisma.patientServicePurchase.findMany({
    where: { professionalUserId: userId, patientId },
    orderBy: [{ purchasedAt: "desc" }],
    include: {
      service: { select: { name: true } },
      sessions: {
        select: {
          id: true,
          sequence: true,
          status: true,
          consumedAt: true,
          allocatedPriceCents: true,
        },
        orderBy: { sequence: "asc" },
      },
    },
  });

  const data = purchases.map((p) => {
    const pendingCount = p.sessions.filter((s) => s.status === PatientServiceSessionStatus.PENDING)
      .length;
    const consumedCount = p.sessions.filter(
      (s) => s.status === PatientServiceSessionStatus.CONSUMED,
    ).length;
    return {
      purchase: {
        id: p.id,
        type: p.type,
        agreedPriceCents: p.agreedPriceCents,
        purchasedAt: p.purchasedAt,
        notes: p.notes,
        serviceName: p.service.name,
      },
      pendingCount,
      consumedCount,
      sessions: p.sessions,
    };
  });

  return { success: true, data };
}

const consumeManualSchema = z.object({ sessionId: z.string().min(1) });

export async function consumeServiceSessionManual(
  input: unknown,
): Promise<ClinicFinanceActionResult> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const parsed = consumeManualSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }

  const r = await consumeSessionManually(parsed.data.sessionId, userId);
  if (!r.ok) {
    return { success: false, error: r.error };
  }

  const rel = await prisma.patientServiceSession.findFirst({
    where: {
      id: parsed.data.sessionId,
      purchase: { professionalUserId: userId },
    },
    select: { purchase: { select: { patientId: true } } },
  });
  if (rel?.purchase?.patientId) {
    revalidatePath(`/dashboard/patients/${rel.purchase.patientId}`);
  }
  revalidatePath("/dashboard/finances");
  return { success: true };
}
