"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { DateTime } from "luxon";
import {
  PatientServicePurchaseType,
  PatientServiceSessionStatus,
  FinancialTransactionKind,
  FinancialTransactionMethod,
  ExpenseNature,
  FinancialEntrySource,
  RecurringExpenseFrequency,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { normalizeCatalogServiceFields } from "@/lib/finance/catalog-service-name";
import { splitCentsAcrossParts } from "@/lib/finance/split-cents";
import { consumeSessionManually } from "@/lib/finance/reconcile-session";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";
import {
  FINANCE_PERIOD_PRESETS,
  resolveFinancePeriod,
  previousFinancePeriod,
  type ResolvedFinancePeriod,
} from "@/lib/finance/period";
import { materializeRecurringExpensesForRange } from "@/lib/finance/recurring-expense";
import { getIntraUserContext } from "@/lib/intra-user/context";
import {
  assertPatientAccessible,
  getPatientAccessScope,
  PROFILE_REQUIRED_ERROR,
} from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import { requireOfficeFinanceUser } from "@/lib/office-finance-access";

/**
 * Papel financeiro do perfil ativo. Planos individuais e o dono operam como ADMIN.
 * MEMBER (clínica) tem acesso restrito: só Catálogo (visualização) e Adicionar Entradas.
 * Sem perfil ativo em plano de equipe → DENIED (fail-closed; nunca promover a ADMIN).
 */
async function getFinanceAccessRole(): Promise<"ADMIN" | "MEMBER" | "DENIED"> {
  const ctx = await getIntraUserContext();
  if (!ctx) return "DENIED";
  if (!ctx.isClinica) return "ADMIN";
  if (ctx.requiresProfileSelection || !ctx.activeIntraUser) return "DENIED";
  return ctx.activeIntraUser.role;
}

async function requireFinanceAdmin(): Promise<{ ok: true } | { ok: false; error: string }> {
  const planAccess = await requireOfficeFinanceUser();
  if (!planAccess.ok) {
    return planAccess;
  }
  const role = await getFinanceAccessRole();
  if (role === "DENIED") {
    return { ok: false, error: "Selecione o perfil profissional para continuar." };
  }
  if (role !== "ADMIN") {
    return {
      ok: false,
      error: "Acesso restrito: apenas administradores da clínica podem ver esta área financeira.",
    };
  }
  return { ok: true };
}

/** Papel financeiro do perfil ativo para a UI condicional (ADMIN vê tudo; MEMBER restrito). */
export async function getFinanceAccess(): Promise<
  ClinicFinanceActionResult<{ role: "ADMIN" | "MEMBER" }>
> {
  const ctx = await getIntraUserContext();
  if (!ctx) {
    return { success: false, error: "Não autenticado." };
  }
  const planAccess = await requireOfficeFinanceUser();
  if (!planAccess.ok) {
    return { success: false, error: planAccess.error };
  }
  if (ctx.isClinica && (ctx.requiresProfileSelection || !ctx.activeIntraUser)) {
    return { success: false, error: "Selecione o perfil profissional para continuar." };
  }
  // Planos individuais (e dono sem seletor) operam como ADMIN; clínica usa o papel do perfil.
  const role: "ADMIN" | "MEMBER" = !ctx.isClinica
    ? "ADMIN"
    : ctx.activeIntraUser!.role;
  return { success: true, data: { role } };
}

export type ClinicFinanceActionResult<T = unknown> =
  | { success: true; data?: T }
  | { success: false; error: string };

async function assertPatientOwnedByProfessional(patientId: string, _professionalUserId: string) {
  void _professionalUserId;
  const access = await assertPatientAccessible(patientId);
  if (!access.ok) {
    return {
      ok: false as const,
      error: access.error ?? "Paciente não encontrado ou sem permissão.",
    };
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
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  const parsed = upsertServiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const { id, name, description, defaultPriceCents, active } = parsed.data;
  const normalized = normalizeCatalogServiceFields(name, description ?? null);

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
        name: normalized.name,
        description: normalized.description ? sanitizeText(normalized.description) : null,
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
      name: sanitizeText(normalized.name),
      description: normalized.description ? sanitizeText(normalized.description) : null,
      defaultPriceCents,
      active: active ?? true,
    },
    select: { id: true },
  });
  revalidatePath("/dashboard/finances");
  return { success: true, data: { id: row.id } };
}

const deleteServiceSchema = z.object({
  id: z.string().min(1),
});

export async function deleteProfessionalService(
  input: unknown,
): Promise<ClinicFinanceActionResult> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  const parsed = deleteServiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }

  const existing = await prisma.professionalService.findFirst({
    where: { id: parsed.data.id, userId },
    select: { id: true, name: true },
  });
  if (!existing) {
    return { success: false, error: "Serviço não encontrado." };
  }

  const linkedPurchases = await prisma.patientServicePurchase.count({
    where: { professionalServiceId: existing.id, professionalUserId: userId },
  });
  if (linkedPurchases > 0) {
    return {
      success: false,
      error:
        "Este serviço tem vendas vinculadas e não pode ser excluído. Desative-o no catálogo em vez disso.",
    };
  }

  await prisma.professionalService.delete({ where: { id: existing.id } });
  revalidatePath("/dashboard/finances");
  return { success: true };
}

const bulkImportServicesSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(500),
        description: z.string().trim().max(4000).optional(),
        defaultPriceCents: z.coerce.number().int().min(0).max(100_000_000).default(0),
      }),
    )
    .min(1)
    .max(50),
});

function preprocessBulkCatalogImport(input: unknown): unknown {
  if (!input || typeof input !== "object") return input;
  const body = input as { items?: unknown[] };
  if (!Array.isArray(body.items)) return input;
  return {
    items: body.items.map((item) => {
      if (!item || typeof item !== "object") return item;
      const row = item as {
        name?: unknown;
        description?: unknown;
        defaultPriceCents?: unknown;
      };
      if (typeof row.name !== "string") return item;
      const { name, description } = normalizeCatalogServiceFields(
        row.name,
        typeof row.description === "string" ? row.description : null,
      );
      return {
        ...row,
        name,
        description: description ?? undefined,
      };
    }),
  };
}

export async function bulkImportProfessionalServices(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ count: number }>> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  const parsed = bulkImportServicesSchema.safeParse(preprocessBulkCatalogImport(input));
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }

  const existing = await prisma.professionalService.findMany({
    where: { userId },
    select: { name: true },
  });
  const existingNames = new Set(
    existing.map((row) =>
      row.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim(),
    ),
  );

  let created = 0;
  for (const item of parsed.data.items) {
    const key = item.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    if (!key || existingNames.has(key)) continue;
    existingNames.add(key);
    await prisma.professionalService.create({
      data: {
        userId,
        name: sanitizeText(item.name),
        description: item.description ? sanitizeText(item.description) : null,
        defaultPriceCents: item.defaultPriceCents,
        active: true,
      },
    });
    created += 1;
  }

  if (created === 0) {
    return {
      success: false,
      error: "Nenhum serviço novo para importar (todos já existem no catálogo).",
    };
  }

  revalidatePath("/dashboard/finances");
  return { success: true, data: { count: created } };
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
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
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
    idempotencyKey: z.string().trim().min(8).max(200).optional(),
    originAppointmentId: z.string().trim().min(1).optional(),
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
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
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
    idempotencyKey,
    originAppointmentId,
  } = parsed.data;

  const own = await assertPatientOwnedByProfessional(patientId, userId);
  if (!own.ok) {
    return { success: false, error: own.error };
  }

  const svc = await prisma.professionalService.findFirst({
    where: { id: professionalServiceId, userId, active: true },
    select: { id: true },
  });
  if (!svc) {
    return { success: false, error: "Serviço ativo não encontrado no seu catálogo." };
  }

  const purchaseType =
    type === "SINGLE" ? PatientServicePurchaseType.SINGLE : PatientServicePurchaseType.PACKAGE;
  const sessions = purchaseType === PatientServicePurchaseType.SINGLE ? 1 : (sessionCountTotal as number);

  const allocation = splitCentsAcrossParts(agreedPriceCents, sessions);

  try {
    const purchaseId = await prisma.$transaction(async (tx) => {
      const existingPurchase =
        idempotencyKey || originAppointmentId
          ? await tx.patientServicePurchase.findFirst({
              where: {
                professionalUserId: userId,
                OR: [
                  ...(idempotencyKey ? [{ idempotencyKey }] : []),
                  ...(originAppointmentId ? [{ originAppointmentId }] : []),
                ],
              },
              select: {
                id: true,
                patientId: true,
                professionalServiceId: true,
                type: true,
                sessionCountTotal: true,
                agreedPriceCents: true,
                transactions: {
                  where: { kind: FinancialTransactionKind.INCOME },
                  select: { amountCents: true, method: true, occurredAt: true },
                  take: 1,
                },
              },
            })
          : null;

      if (existingPurchase) {
        const sameCommand =
          existingPurchase.patientId === patientId &&
          existingPurchase.professionalServiceId === professionalServiceId &&
          existingPurchase.type === purchaseType &&
          existingPurchase.sessionCountTotal === sessions &&
          existingPurchase.agreedPriceCents === agreedPriceCents &&
          Boolean(existingPurchase.transactions.length) === Boolean(registerIncomePayment) &&
          (!registerIncomePayment ||
            (existingPurchase.transactions[0]?.amountCents === agreedPriceCents &&
              existingPurchase.transactions[0]?.method === paymentMethod &&
              existingPurchase.transactions[0]?.occurredAt.getTime() ===
                paymentOccurredAt?.getTime()));
        if (!sameCommand) {
          throw new Error("A chave desta operação já foi usada em outra venda.");
        }
        return existingPurchase.id;
      }

      if (originAppointmentId) {
        const origin = await tx.appointment.findFirst({
          where: {
            id: originAppointmentId,
            professionalUserId: userId,
            patientId,
          },
          select: { id: true },
        });
        if (!origin) {
          throw new Error("A marcação de origem não pertence ao paciente selecionado.");
        }
      }

      const purchase = await tx.patientServicePurchase.create({
        data: {
          professionalUserId: userId,
          patientId,
          professionalServiceId,
          idempotencyKey: idempotencyKey ?? null,
          originAppointmentId: originAppointmentId ?? null,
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
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002" &&
      (idempotencyKey || originAppointmentId)
    ) {
      const existing = await prisma.patientServicePurchase.findFirst({
        where: {
          professionalUserId: userId,
          OR: [
            ...(idempotencyKey ? [{ idempotencyKey }] : []),
            ...(originAppointmentId ? [{ originAppointmentId }] : []),
          ],
        },
        select: {
          id: true,
          patientId: true,
          professionalServiceId: true,
          type: true,
          sessionCountTotal: true,
          agreedPriceCents: true,
          transactions: {
            where: { kind: FinancialTransactionKind.INCOME },
            select: { amountCents: true, method: true, occurredAt: true },
            take: 1,
          },
        },
      });
      if (
        existing &&
        existing.patientId === patientId &&
        existing.professionalServiceId === professionalServiceId &&
        existing.type === purchaseType &&
        existing.sessionCountTotal === sessions &&
        existing.agreedPriceCents === agreedPriceCents &&
        Boolean(existing.transactions.length) === Boolean(registerIncomePayment) &&
        (!registerIncomePayment ||
          (existing.transactions[0]?.amountCents === agreedPriceCents &&
            existing.transactions[0]?.method === paymentMethod &&
            existing.transactions[0]?.occurredAt.getTime() === paymentOccurredAt?.getTime()))
      ) {
        return { success: true, data: { purchaseId: existing.id } };
      }
    }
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
  /** Só relevante para EXPENSE. Default VARIABLE (flutuante) quando despesa. */
  expenseNature: z.enum(["FIXED", "VARIABLE"]).optional(),
  category: z.string().trim().max(120).optional(),
  source: z.enum(["MANUAL", "AUDIO", "PHOTO", "AGENT", "RECURRING"]).optional(),
});

export async function createFinancialTransaction(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ id: string }>> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;

  const role = await getFinanceAccessRole();
  if (role === "DENIED") {
    return { success: false, error: "Selecione o perfil profissional para continuar." };
  }

  const parsed = createTxSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const {
    kind,
    amountCents,
    occurredAt,
    method,
    description,
    patientId,
    purchaseId,
    expenseNature,
    category,
    source,
  } = parsed.data;

  // MEMBER: só entradas (INCOME) vinculadas a paciente no escopo; nunca despesas globais.
  if (role === "MEMBER") {
    if (kind !== "INCOME") {
      return {
        success: false,
        error: "Membros da equipe só podem registrar entradas (receitas), não despesas.",
      };
    }
    if (!patientId) {
      return {
        success: false,
        error: "Informe o paciente para registrar a entrada.",
      };
    }
  }

  if (patientId) {
    const own = await assertPatientOwnedByProfessional(patientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
  }

  if (purchaseId) {
    // Isolamento por tenant: professionalUserId = User (tenant) pagante.
    const purchase = await prisma.patientServicePurchase.findFirst({
      where: { id: purchaseId, professionalUserId: userId },
      select: { id: true, patientId: true },
    });
    if (!purchase) {
      return { success: false, error: "Compra não encontrada." };
    }
    // MEMBER só referencia compras de pacientes no seu escopo; sem paciente → negar.
    if (role === "MEMBER") {
      if (!purchase.patientId) {
        return {
          success: false,
          error: "Membros só podem vincular compras associadas a um paciente acessível.",
        };
      }
      const ownPurchase = await assertPatientOwnedByProfessional(
        purchase.patientId,
        userId,
      );
      if (!ownPurchase.ok) {
        return { success: false, error: ownPurchase.error };
      }
      // Consistência: se a entrada também informa patientId, deve bater com a compra.
      if (patientId && patientId !== purchase.patientId) {
        return {
          success: false,
          error: "A compra informada não pertence ao paciente selecionado.",
        };
      }
    }
  }

  // Natureza só faz sentido em despesa; receita ignora. Default de despesa = VARIABLE.
  const resolvedNature =
    kind === "EXPENSE"
      ? ((expenseNature ?? "VARIABLE") as ExpenseNature)
      : null;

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
      expenseNature: resolvedNature,
      category: category ? sanitizeText(category) : null,
      source: (source ?? "MANUAL") as FinancialEntrySource,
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
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const role = await getFinanceAccessRole();
  if (role === "DENIED") {
    return { success: false, error: PROFILE_REQUIRED_ERROR };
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

  // ADMIN: extrato completo. MEMBER: só INCOME de pacientes no seu escopo (não relatório global).
  const where: Prisma.FinancialTransactionWhereInput = {
    professionalUserId: userId,
    occurredAt: { gte: start, lte: end },
  };

  if (role === "MEMBER") {
    const scope = await getPatientAccessScope();
    if (!scope || scope.denied || !scope.activeIntraUser) {
      return { success: false, error: PROFILE_REQUIRED_ERROR };
    }
    // MEMBER: só INCOME de pacientes no escopo — resolve IDs explicitamente (fail-closed).
    where.kind = FinancialTransactionKind.INCOME;
    const scopeWhere = buildPatientScopeWhere({
      tenantId: scope.tenantId,
      activeIntraUser: scope.activeIntraUser,
    });
    const scopedPatients = await prisma.patient.findMany({
      where: scopeWhere,
      select: { id: true },
    });
    const scopedPatientIds = scopedPatients.map((p) => p.id);
    if (patientId) {
      where.patientId = scopedPatientIds.includes(patientId)
        ? patientId
        : { in: [] };
    } else if (scopedPatientIds.length > 0) {
      where.patientId = { in: scopedPatientIds };
    } else {
      where.patientId = { in: [] };
    }
  } else if (patientId) {
    where.patientId = patientId;
  }

  const rows = await prisma.financialTransaction.findMany({
    where,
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
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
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

// ============================================================
// Despesas fixas recorrentes (gastos fixos salvos)
// ============================================================

const upsertRecurringExpenseSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(200),
  amountCents: z.coerce.number().int().min(1).max(500_000_000),
  category: z.string().trim().max(120).optional(),
  method: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]).optional(),
  frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]).optional(),
  anchorDay: z.coerce.number().int().min(1).max(31).optional(),
  notes: z.string().trim().max(2000).optional(),
  active: z.boolean().optional(),
});

export async function upsertRecurringExpense(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ id: string }>> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  const parsed = upsertRecurringExpenseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const { id, name, amountCents, category, method, frequency, anchorDay, notes, active } =
    parsed.data;

  const data = {
    name: sanitizeText(name),
    amountCents,
    category: category ? sanitizeText(category) : null,
    method: (method ?? "OTHER") as FinancialTransactionMethod,
    frequency: (frequency ?? "MONTHLY") as RecurringExpenseFrequency,
    anchorDay: anchorDay ?? 1,
    notes: notes ? sanitizeText(notes) : null,
    ...(active !== undefined ? { active } : {}),
  };

  if (id) {
    const existing = await prisma.recurringExpense.findFirst({
      where: { id, professionalUserId: userId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Despesa fixa não encontrada." };
    }
    await prisma.recurringExpense.update({ where: { id }, data });
    revalidatePath("/dashboard/finances");
    return { success: true, data: { id } };
  }

  const row = await prisma.recurringExpense.create({
    data: { professionalUserId: userId, ...data, active: active ?? true },
    select: { id: true },
  });
  revalidatePath("/dashboard/finances");
  return { success: true, data: { id: row.id } };
}

export async function listRecurringExpenses(): Promise<
  ClinicFinanceActionResult<
    Array<{
      id: string;
      name: string;
      amountCents: number;
      category: string | null;
      method: FinancialTransactionMethod;
      frequency: RecurringExpenseFrequency;
      anchorDay: number;
      active: boolean;
      notes: string | null;
    }>
  >
> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  const rows = await prisma.recurringExpense.findMany({
    where: { professionalUserId: userId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      amountCents: true,
      category: true,
      method: true,
      frequency: true,
      anchorDay: true,
      active: true,
      notes: true,
    },
  });
  return { success: true, data: rows };
}

const setRecurringActiveSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
});

export async function setRecurringExpenseActive(
  input: unknown,
): Promise<ClinicFinanceActionResult> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  const parsed = setRecurringActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }
  const existing = await prisma.recurringExpense.findFirst({
    where: { id: parsed.data.id, professionalUserId: userId },
    select: { id: true },
  });
  if (!existing) {
    return { success: false, error: "Despesa fixa não encontrada." };
  }
  await prisma.recurringExpense.update({
    where: { id: parsed.data.id },
    data: {
      active: parsed.data.active,
      endedAt: parsed.data.active ? null : new Date(),
    },
  });
  revalidatePath("/dashboard/finances");
  return { success: true };
}

// ============================================================
// Relatório de período (bruto / despesa fixa / variável / líquido)
// ============================================================

export type FinancePeriodTotals = {
  grossIncomeCents: number;
  fixedExpenseCents: number;
  variableExpenseCents: number;
  totalExpenseCents: number;
  netCents: number;
  transactionCount: number;
};

export type FinancePeriodReport = {
  preset: (typeof FINANCE_PERIOD_PRESETS)[number];
  label: string;
  periodKey: string;
  anchorIso: string;
  startIso: string;
  endIso: string;
  totals: FinancePeriodTotals;
  previous: {
    label: string;
    totals: FinancePeriodTotals;
    grossDeltaPct: number | null;
    netDeltaPct: number | null;
  };
  byCategory: Array<{ category: string; incomeCents: number; expenseCents: number }>;
  byMethod: Array<{ method: FinancialTransactionMethod; incomeCents: number; expenseCents: number }>;
  topPatients: Array<{ patientId: string; name: string; incomeCents: number }>;
  timeseries: Array<{ key: string; label: string; incomeCents: number; expenseCents: number; netCents: number }>;
};

const periodReportSchema = z.object({
  preset: z.enum(FINANCE_PERIOD_PRESETS),
  anchorIso: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  offset: z.coerce.number().int().min(-1200).max(1200).optional(),
});

type TxRow = {
  kind: FinancialTransactionKind;
  amountCents: number;
  occurredAt: Date;
  method: FinancialTransactionMethod;
  category: string | null;
  expenseNature: ExpenseNature | null;
  patientId: string | null;
};

function emptyTotals(): FinancePeriodTotals {
  return {
    grossIncomeCents: 0,
    fixedExpenseCents: 0,
    variableExpenseCents: 0,
    totalExpenseCents: 0,
    netCents: 0,
    transactionCount: 0,
  };
}

function accumulateTotals(rows: TxRow[]): FinancePeriodTotals {
  const t = emptyTotals();
  t.transactionCount = rows.length;
  for (const r of rows) {
    if (r.kind === FinancialTransactionKind.INCOME) {
      t.grossIncomeCents += r.amountCents;
    } else if (r.expenseNature === ExpenseNature.FIXED) {
      t.fixedExpenseCents += r.amountCents;
    } else {
      t.variableExpenseCents += r.amountCents;
    }
  }
  t.totalExpenseCents = t.fixedExpenseCents + t.variableExpenseCents;
  t.netCents = t.grossIncomeCents - t.totalExpenseCents;
  return t;
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

/** Granularidade da série temporal por preset. */
function timeseriesBucket(
  preset: (typeof FINANCE_PERIOD_PRESETS)[number],
): "hour" | "day" | "month" {
  if (preset === "DAY") return "hour";
  if (preset === "WEEK" || preset === "MONTH") return "day";
  return "month";
}

function buildTimeseries(
  rows: TxRow[],
  preset: (typeof FINANCE_PERIOD_PRESETS)[number],
  tz: string,
): FinancePeriodReport["timeseries"] {
  const bucket = timeseriesBucket(preset);
  const map = new Map<string, { label: string; incomeCents: number; expenseCents: number }>();
  for (const r of rows) {
    const dt = DateTime.fromJSDate(r.occurredAt, { zone: "utc" }).setZone(tz);
    let key: string;
    let label: string;
    if (bucket === "hour") {
      key = dt.toFormat("yyyy-LL-dd-HH");
      label = dt.toFormat("HH'h'");
    } else if (bucket === "day") {
      key = dt.toFormat("yyyy-LL-dd");
      label = dt.toFormat("dd/LL");
    } else {
      key = dt.toFormat("yyyy-LL");
      label = dt.toFormat("LL/yy");
    }
    const cur = map.get(key) ?? { label, incomeCents: 0, expenseCents: 0 };
    if (r.kind === FinancialTransactionKind.INCOME) cur.incomeCents += r.amountCents;
    else cur.expenseCents += r.amountCents;
    map.set(key, cur);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, v]) => ({
      key,
      label: v.label,
      incomeCents: v.incomeCents,
      expenseCents: v.expenseCents,
      netCents: v.incomeCents - v.expenseCents,
    }));
}

async function loadPeriodRows(
  professionalUserId: string,
  period: ResolvedFinancePeriod,
): Promise<TxRow[]> {
  return prisma.financialTransaction.findMany({
    where: {
      professionalUserId,
      occurredAt: { gte: period.startUtc, lt: period.endUtc },
    },
    select: {
      kind: true,
      amountCents: true,
      occurredAt: true,
      method: true,
      category: true,
      expenseNature: true,
      patientId: true,
    },
    orderBy: { occurredAt: "asc" },
  });
}

/**
 * Relatório completo do período escolhido (dia/semana/mês/trimestre/semestre/ano).
 * Materializa as despesas fixas do período atual e do anterior antes de somar,
 * garantindo que o líquido bate com a lista de lançamentos.
 *
 * Uso interno (worker assíncrono do agente) — sem sessão Supabase.
 */
export async function getFinancePeriodReportForUser(
  professionalUserId: string,
  input: unknown,
): Promise<ClinicFinanceActionResult<FinancePeriodReport>> {
  const parsed = periodReportSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }

  const tz = DEFAULT_SCHEDULE_TIMEZONE;
  const period = resolveFinancePeriod({
    preset: parsed.data.preset,
    anchorIso: parsed.data.anchorIso ?? null,
    offset: parsed.data.offset ?? 0,
    timezone: tz,
  });
  const prev = previousFinancePeriod(period);

  await Promise.all([
    materializeRecurringExpensesForRange({
      professionalUserId,
      startUtc: period.startUtc,
      endUtc: period.endUtc,
      timezone: tz,
    }),
    materializeRecurringExpensesForRange({
      professionalUserId,
      startUtc: prev.startUtc,
      endUtc: prev.endUtc,
      timezone: tz,
    }),
  ]);

  const [rows, prevRows] = await Promise.all([
    loadPeriodRows(professionalUserId, period),
    loadPeriodRows(professionalUserId, prev),
  ]);

  const totals = accumulateTotals(rows);
  const prevTotals = accumulateTotals(prevRows);

  const catMap = new Map<string, { incomeCents: number; expenseCents: number }>();
  for (const r of rows) {
    const cat =
      (r.category && r.category.trim()) ||
      (r.kind === FinancialTransactionKind.INCOME ? "Receitas" : "Sem categoria");
    const cur = catMap.get(cat) ?? { incomeCents: 0, expenseCents: 0 };
    if (r.kind === FinancialTransactionKind.INCOME) cur.incomeCents += r.amountCents;
    else cur.expenseCents += r.amountCents;
    catMap.set(cat, cur);
  }
  const byCategory = [...catMap.entries()]
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.expenseCents + b.incomeCents - (a.expenseCents + a.incomeCents));

  const methodMap = new Map<
    FinancialTransactionMethod,
    { incomeCents: number; expenseCents: number }
  >();
  for (const r of rows) {
    const cur = methodMap.get(r.method) ?? { incomeCents: 0, expenseCents: 0 };
    if (r.kind === FinancialTransactionKind.INCOME) cur.incomeCents += r.amountCents;
    else cur.expenseCents += r.amountCents;
    methodMap.set(r.method, cur);
  }
  const byMethod = [...methodMap.entries()].map(([method, v]) => ({ method, ...v }));

  const patientMap = new Map<string, number>();
  for (const r of rows) {
    if (r.kind === FinancialTransactionKind.INCOME && r.patientId) {
      patientMap.set(r.patientId, (patientMap.get(r.patientId) ?? 0) + r.amountCents);
    }
  }
  const topPatientIds = [...patientMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  let topPatients: FinancePeriodReport["topPatients"] = [];
  if (topPatientIds.length > 0) {
    const patients = await prisma.patient.findMany({
      where: { id: { in: topPatientIds.map(([id]) => id) }, userId: professionalUserId },
      select: { id: true, name: true },
    });
    const nameById = new Map(patients.map((p) => [p.id, p.name]));
    topPatients = topPatientIds.map(([patientId, incomeCents]) => ({
      patientId,
      name: nameById.get(patientId) ?? "Paciente",
      incomeCents,
    }));
  }

  return {
    success: true,
    data: {
      preset: period.preset,
      label: period.label,
      periodKey: period.periodKey,
      anchorIso: period.anchorIso,
      startIso: period.startUtc.toISOString(),
      endIso: period.endUtc.toISOString(),
      totals,
      previous: {
        label: prev.label,
        totals: prevTotals,
        grossDeltaPct: pctDelta(totals.grossIncomeCents, prevTotals.grossIncomeCents),
        netDeltaPct: pctDelta(totals.netCents, prevTotals.netCents),
      },
      byCategory,
      byMethod,
      topPatients,
      timeseries: buildTimeseries(rows, period.preset, tz),
    },
  };
}

export async function getFinancePeriodReport(
  input: unknown,
): Promise<ClinicFinanceActionResult<FinancePeriodReport>> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  return getFinancePeriodReportForUser(userId, input);
}

const consumeManualSchema = z.object({
  sessionId: z.string().min(1),
  consumedAt: z.coerce.date().optional(),
});

export async function consumeServiceSessionManual(
  input: unknown,
): Promise<ClinicFinanceActionResult> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;

  const role = await getFinanceAccessRole();
  if (role === "DENIED") {
    return { success: false, error: "Selecione o perfil profissional para continuar." };
  }

  const parsed = consumeManualSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  if (
    parsed.data.consumedAt &&
    parsed.data.consumedAt.getTime() > Date.now() + 24 * 60 * 60 * 1000
  ) {
    return { success: false, error: "A data da realização não pode estar no futuro." };
  }

  // Validação de escopo do paciente ocorre DENTRO da transação de consumo
  // (evita TOCTOU entre pré-check e mutate).
  let revalidatePatientId: string | null = null;
  const r = await consumeSessionManually(parsed.data.sessionId, userId, {
    consumedAt: parsed.data.consumedAt,
    assertPatientAccess: async (patientId) => {
      revalidatePatientId = patientId;
      if (patientId) {
        return assertPatientOwnedByProfessional(patientId, userId);
      }
      if (role === "MEMBER") {
        return {
          ok: false,
          error: "Acesso restrito: apenas administradores podem consumir esta sessão.",
        };
      }
      return { ok: true };
    },
  });
  if (!r.ok) {
    return { success: false, error: r.error };
  }

  if (revalidatePatientId) {
    revalidatePath(`/dashboard/patients/${revalidatePatientId}`);
  }
  revalidatePath("/dashboard/finances");
  return { success: true };
}
