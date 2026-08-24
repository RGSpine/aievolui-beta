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
  SessionConsumptionSource,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { normalizeCatalogServiceFields } from "@/lib/finance/catalog-service-name";
import { splitCentsAcrossParts } from "@/lib/finance/split-cents";
import {
  consumePendingSessionsWithDatesInTx,
  consumePurchaseSessionsByDates,
  consumeSessionManually,
  reorderPurchaseSessionsChronologically,
} from "@/lib/finance/reconcile-session";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";
import {
  getFinanceAccessRole,
  requireFinanceAdmin,
} from "@/lib/finance/finance-rbac";
import { assertServiceSpaceOwned } from "@/app/actions/service-spaces";
import {
  parseServiceSpaceViewParam,
  serviceSpaceWhere,
} from "@/lib/service-spaces/access";
import {
  getFinancePeriodReportForUser,
  type FinancePeriodReport,
} from "@/lib/finance/period-report";
import { getIntraUserContext } from "@/lib/intra-user/context";
import {
  assertPatientAccessible,
  getPatientAccessScope,
  PROFILE_REQUIRED_ERROR,
} from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import { requireOfficeFinanceUser } from "@/lib/office-finance-access";
import {
  createPurchaseSchema,
  evolutionBlocksStandalonePurchase,
  originAppointmentBlocksNewPurchase,
  P2_GATE_MESSAGES,
} from "@/lib/finance/purchase-schema";
import { buildFinanceDeepLink } from "@/lib/finance/finance-deep-link";

export type { FinancePeriodReport, FinancePeriodTotals } from "@/lib/finance/period-report";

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
  serviceSpaceId: z.string().min(1).nullable().optional(),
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
  const { id, name, description, defaultPriceCents, active, serviceSpaceId } = parsed.data;
  const normalized = normalizeCatalogServiceFields(name, description ?? null);

  if (id) {
    const existing = await prisma.professionalService.findFirst({
      where: { id, userId },
      select: { id: true, serviceSpaceId: true },
    });
    if (!existing) {
      return { success: false, error: "Serviço não encontrado." };
    }
    const spaceCheck = await assertServiceSpaceOwned(
      serviceSpaceId === undefined ? undefined : serviceSpaceId,
      userId,
      {
        allowInactive:
          serviceSpaceId != null && existing.serviceSpaceId === serviceSpaceId,
      },
    );
    if (!spaceCheck.ok) return { success: false, error: spaceCheck.error };

    await prisma.professionalService.update({
      where: { id },
      data: {
        name: normalized.name,
        description: normalized.description ? sanitizeText(normalized.description) : null,
        defaultPriceCents,
        ...(active !== undefined ? { active } : {}),
        ...(serviceSpaceId !== undefined ? { serviceSpaceId: spaceCheck.spaceId } : {}),
      },
    });
    revalidatePath("/dashboard/finances");
    return { success: true, data: { id } };
  }

  const spaceCheck = await assertServiceSpaceOwned(
    serviceSpaceId === undefined ? undefined : serviceSpaceId,
    userId,
  );
  if (!spaceCheck.ok) return { success: false, error: spaceCheck.error };

  const row = await prisma.professionalService.create({
    data: {
      userId,
      name: sanitizeText(normalized.name),
      description: normalized.description ? sanitizeText(normalized.description) : null,
      defaultPriceCents,
      active: active ?? true,
      serviceSpaceId: spaceCheck.spaceId,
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
      serviceSpaceId: string | null;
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
      serviceSpaceId: true,
    },
  });
  return { success: true, data: rows };
}

async function consumeFirstPurchaseSessionInTx(
  tx: Prisma.TransactionClient,
  params: {
    purchaseId: string;
    professionalUserId: string;
    patientId: string;
    consumeAt: Date;
    evolutionId?: string;
  },
): Promise<boolean> {
  const calendarDayLocal = DateTime.fromJSDate(params.consumeAt, { zone: "utc" })
    .setZone(DEFAULT_SCHEDULE_TIMEZONE)
    .toFormat("yyyy-LL-dd");

  // Mesmo lock / regra same-day de tryConsumePendingSessionForPatient.
  await tx.$executeRaw(
    Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`${params.professionalUserId}:${params.patientId}:${calendarDayLocal}`}))`,
  );

  if (params.evolutionId) {
    const already = await tx.sessionConsumptionEvent.findUnique({
      where: { evolutionId: params.evolutionId },
      select: { id: true },
    });
    if (already) return false;
  }

  const sameDayAuto = await tx.sessionConsumptionEvent.findFirst({
    where: {
      professionalUserId: params.professionalUserId,
      patientId: params.patientId,
      calendarDayLocal,
      source: {
        in: [
          SessionConsumptionSource.APPOINTMENT_COMPLETED,
          SessionConsumptionSource.EVOLUTION_RECORDED,
        ],
      },
    },
    select: { id: true },
  });
  if (sameDayAuto) return false;

  const first = await tx.patientServiceSession.findFirst({
    where: {
      purchaseId: params.purchaseId,
      status: PatientServiceSessionStatus.PENDING,
    },
    orderBy: { sequence: "asc" },
    select: { id: true },
  });
  if (!first) return false;

  const claimed = await tx.patientServiceSession.updateMany({
    where: {
      id: first.id,
      status: PatientServiceSessionStatus.PENDING,
    },
    data: {
      status: PatientServiceSessionStatus.CONSUMED,
      consumedAt: params.consumeAt,
    },
  });
  if (claimed.count !== 1) return false;

  await tx.sessionConsumptionEvent.create({
    data: {
      professionalUserId: params.professionalUserId,
      patientId: params.patientId,
      sessionId: first.id,
      source: params.evolutionId
        ? SessionConsumptionSource.EVOLUTION_RECORDED
        : SessionConsumptionSource.MANUAL,
      consumedAtAnchor: params.consumeAt,
      calendarDayLocal,
      appointmentId: null,
      evolutionId: params.evolutionId ?? null,
    },
  });

  await reorderPurchaseSessionsChronologically(tx, params.purchaseId);

  return true;
}

/**
 * Baixa histórica (áudio Serviços/Fiscal): marca as primeiras N sessões PENDING
 * como CONSUMED nas datas informadas (ordem cronológica do array).
 */
async function consumePreConsumedSessionsInTx(
  tx: Prisma.TransactionClient,
  params: {
    purchaseId: string;
    professionalUserId: string;
    patientId: string;
    sessions: Array<{ consumedAt: Date }>;
  },
): Promise<number> {
  if (params.sessions.length === 0) return 0;
  const { consumed } = await consumePendingSessionsWithDatesInTx(tx, {
    purchaseId: params.purchaseId,
    professionalUserId: params.professionalUserId,
    patientId: params.patientId,
    dates: params.sessions.map((s) => s.consumedAt),
  });
  return consumed;
}

/**
 * P2: evolução vinculada à Agenda não pode abrir venda paralela na Nova Evolução.
 * A marcação é dona do serviço / receita / baixa de sessão.
 */
async function assertEvolutionAllowsStandalonePurchase(params: {
  userId: string;
  patientId: string;
  evolutionId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const evo = await prisma.evolution.findFirst({
    where: {
      id: params.evolutionId,
      patientId: params.patientId,
      patient: { userId: params.userId },
    },
    select: {
      id: true,
      appointmentId: true,
      appointment: {
        select: {
          id: true,
          patientServiceSessionId: true,
          originatedPurchase: { select: { id: true } },
        },
      },
    },
  });
  if (!evo) {
    return { ok: false, error: "Evolução não encontrada para este paciente." };
  }
  if (evolutionBlocksStandalonePurchase(evo)) {
    return {
      ok: false,
      error: P2_GATE_MESSAGES.evolutionAgendaOwned,
    };
  }
  return { ok: true };
}

/**
 * P2: impede contornar a guarda omitindo `evolutionId`.
 * No dia civil atual, evolução com appointmentId bloqueia venda standalone
 * sem `originAppointmentId` (a marcação é dona do financeiro).
 */
async function assertNoAgendaOwnedVisitBlocksStandalonePurchase(params: {
  userId: string;
  patientId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const dayLocal = DateTime.now().setZone(DEFAULT_SCHEDULE_TIMEZONE);
  const startUtc = dayLocal.startOf("day").toUTC().toJSDate();
  const endUtc = dayLocal.endOf("day").toUTC().toJSDate();

  const agendaLinkedEvo = await prisma.evolution.findFirst({
    where: {
      patientId: params.patientId,
      patient: { userId: params.userId },
      appointmentId: { not: null },
      createdAt: { gte: startUtc, lte: endUtc },
    },
    select: { id: true },
  });
  if (agendaLinkedEvo) {
    return {
      ok: false,
      error: P2_GATE_MESSAGES.dayAgendaOwned,
    };
  }

  return { ok: true };
}

/**
 * P2: marcação de origem já ligada a sessão/pacote não aceita nova venda
 * (exceto replay idempotente da mesma compra, tratado depois).
 */
async function assertOriginAppointmentAllowsNewPurchase(params: {
  userId: string;
  patientId: string;
  originAppointmentId: string;
  idempotencyKey?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const appt = await prisma.appointment.findFirst({
    where: {
      id: params.originAppointmentId,
      professionalUserId: params.userId,
      patientId: params.patientId,
    },
    select: {
      id: true,
      patientServiceSessionId: true,
      originatedPurchase: {
        select: { id: true, idempotencyKey: true },
      },
      financialTransaction: {
        select: { id: true, kind: true, voidedAt: true },
      },
    },
  });
  if (!appt) {
    return {
      ok: false,
      error: "A marcação de origem não pertence ao paciente selecionado.",
    };
  }

  const gate = originAppointmentBlocksNewPurchase(
    {
      patientServiceSessionId: appt.patientServiceSessionId,
      originatedPurchase: appt.originatedPurchase,
      financialTransaction:
        appt.financialTransaction && !appt.financialTransaction.voidedAt
          ? {
              id: appt.financialTransaction.id,
              kind: appt.financialTransaction.kind,
            }
          : null,
    },
    params.idempotencyKey,
  );
  if (gate.blocked) {
    return { ok: false, error: gate.reason ?? "Venda não permitida para esta marcação." };
  }

  return { ok: true };
}

export async function createPatientPurchase(
  input: unknown,
): Promise<
  ClinicFinanceActionResult<{ purchaseId: string; firstSessionConsumed?: boolean }>
> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;
  // MEMBER: só entradas avulsas; vendas/pacotes são exclusivos de ADMIN.
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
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
    idempotencyKey,
    originAppointmentId,
    consumeFirstSessionAt,
    evolutionId,
    preConsumedSessions,
  } = parsed.data;

  const own = await assertPatientOwnedByProfessional(patientId, userId);
  if (!own.ok) {
    return { success: false, error: own.error };
  }

  if (evolutionId) {
    const evoGate = await assertEvolutionAllowsStandalonePurchase({
      userId,
      patientId,
      evolutionId,
    });
    if (!evoGate.ok) {
      return { success: false, error: evoGate.error };
    }
  }

  if (originAppointmentId) {
    const apptGate = await assertOriginAppointmentAllowsNewPurchase({
      userId,
      patientId,
      originAppointmentId,
      idempotencyKey,
    });
    if (!apptGate.ok) {
      return { success: false, error: apptGate.error };
    }
  } else {
    // Sem marcação de origem: bloquear venda paralela no dia em que a Agenda já é dona.
    const dayGate = await assertNoAgendaOwnedVisitBlocksStandalonePurchase({
      userId,
      patientId,
    });
    if (!dayGate.ok) {
      return { success: false, error: dayGate.error };
    }
  }

  const svc = await prisma.professionalService.findFirst({
    where: { id: professionalServiceId, userId, active: true },
    select: { id: true, serviceSpaceId: true },
  });
  if (!svc) {
    return { success: false, error: "Serviço ativo não encontrado no seu catálogo." };
  }

  // Id explícito sobrescreve; senão: espaço da marcação de origem → catálogo.
  let spaceInput: string | null = null;
  if (parsed.data.serviceSpaceId != null && parsed.data.serviceSpaceId.length > 0) {
    spaceInput = parsed.data.serviceSpaceId;
  } else {
    let apptSpace: string | null = null;
    if (originAppointmentId) {
      const originAppt = await prisma.appointment.findFirst({
        where: { id: originAppointmentId, professionalUserId: userId },
        select: { serviceSpaceId: true },
      });
      apptSpace = originAppt?.serviceSpaceId ?? null;
    }
    spaceInput = apptSpace ?? svc.serviceSpaceId;
  }
  const spaceCheck = await assertServiceSpaceOwned(spaceInput, userId);
  if (!spaceCheck.ok) return { success: false, error: spaceCheck.error };
  const resolvedSpaceId = spaceCheck.spaceId;

  const purchaseType =
    type === "SINGLE" ? PatientServicePurchaseType.SINGLE : PatientServicePurchaseType.PACKAGE;
  const sessions = purchaseType === PatientServicePurchaseType.SINGLE ? 1 : (sessionCountTotal as number);

  const allocation = splitCentsAcrossParts(agreedPriceCents, sessions);

  try {
    // Pacotes com muitas sessões pré-consumidas (áudio) precisam de timeout maior
    // que o default 5s — mesma causa do P2028 na baixa em lote.
    const purchaseTxTimeoutMs = Math.min(
      60_000,
      Math.max(
        20_000,
        15_000 + (preConsumedSessions?.length ?? 0) * 2_000,
      ),
    );
    const result = await prisma.$transaction(
      async (tx) => {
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
        let firstSessionConsumed = false;
        if (consumeFirstSessionAt) {
          firstSessionConsumed = await consumeFirstPurchaseSessionInTx(tx, {
            purchaseId: existingPurchase.id,
            professionalUserId: userId,
            patientId,
            consumeAt: consumeFirstSessionAt,
            evolutionId,
          });
        }
        return { purchaseId: existingPurchase.id, firstSessionConsumed };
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
          serviceSpaceId: resolvedSpaceId,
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
            serviceSpaceId: resolvedSpaceId,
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

      let firstSessionConsumed = false;
      if (consumeFirstSessionAt) {
        firstSessionConsumed = await consumeFirstPurchaseSessionInTx(tx, {
          purchaseId: purchase.id,
          professionalUserId: userId,
          patientId,
          consumeAt: consumeFirstSessionAt,
          evolutionId,
        });
      } else if (preConsumedSessions && preConsumedSessions.length > 0) {
        const n = await consumePreConsumedSessionsInTx(tx, {
          purchaseId: purchase.id,
          professionalUserId: userId,
          patientId,
          sessions: preConsumedSessions,
        });
        firstSessionConsumed = n > 0;
      }

      return { purchaseId: purchase.id, firstSessionConsumed };
    },
      { maxWait: 15_000, timeout: purchaseTxTimeoutMs },
    );

    revalidatePath("/dashboard/finances");
    revalidatePath(`/dashboard/patients/${patientId}`);
    return {
      success: true,
      data: {
        purchaseId: result.purchaseId,
        firstSessionConsumed: result.firstSessionConsumed || undefined,
      },
    };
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
        let firstSessionConsumed = false;
        if (consumeFirstSessionAt) {
          firstSessionConsumed = await prisma.$transaction((tx) =>
            consumeFirstPurchaseSessionInTx(tx, {
              purchaseId: existing.id,
              professionalUserId: userId,
              patientId,
              consumeAt: consumeFirstSessionAt,
              evolutionId,
            }),
          );
        }
        return {
          success: true,
          data: {
            purchaseId: existing.id,
            firstSessionConsumed: firstSessionConsumed || undefined,
          },
        };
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
  serviceSpaceId: z.string().min(1).nullable().optional(),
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
    serviceSpaceId,
  } = parsed.data;

  const spaceCheck = await assertServiceSpaceOwned(
    serviceSpaceId === undefined ? undefined : serviceSpaceId,
    userId,
  );
  if (!spaceCheck.ok) return { success: false, error: spaceCheck.error };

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

  let resolvedPatientId = patientId ?? null;
  let resolvedAmountCents = amountCents;
  let resolvedSpaceId = spaceCheck.spaceId;

  if (purchaseId) {
    // Isolamento por tenant: professionalUserId = User (tenant) pagante.
    const purchase = await prisma.patientServicePurchase.findFirst({
      where: { id: purchaseId, professionalUserId: userId },
      select: {
        id: true,
        patientId: true,
        agreedPriceCents: true,
        serviceSpaceId: true,
      },
    });
    if (!purchase) {
      return { success: false, error: "Compra não encontrada." };
    }
    // Compra manda no espaço da entrada (evita divergência cliente × compra).
    if (purchase.serviceSpaceId) {
      resolvedSpaceId = purchase.serviceSpaceId;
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
    } else if (patientId && purchase.patientId && patientId !== purchase.patientId) {
      return {
        success: false,
        error: "A compra informada não pertence ao paciente selecionado.",
      };
    }

    // Pagamento de compra: valor deve bater com o acordado (sem desconto silencioso).
    if (kind === "INCOME") {
      if (amountCents !== purchase.agreedPriceCents) {
        return {
          success: false,
          error: `O valor da entrada deve ser exatamente o da compra (R$ ${(purchase.agreedPriceCents / 100).toFixed(2).replace(".", ",")}).`,
        };
      }
      resolvedAmountCents = purchase.agreedPriceCents;
    }

    if (!resolvedPatientId) {
      resolvedPatientId = purchase.patientId;
    }
  }

  // Natureza só faz sentido em despesa; receita ignora. Default de despesa = VARIABLE.
  const resolvedNature =
    kind === "EXPENSE"
      ? ((expenseNature ?? "VARIABLE") as ExpenseNature)
      : null;

  try {
    const row = await prisma.$transaction(async (tx) => {
      // Serializa INCOME por compra (TOCTOU) até o índice único parcial estar aplicado.
      if (kind === "INCOME" && purchaseId) {
        await tx.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`purchase-income:${userId}:${purchaseId}`}))`,
        );
        const already = await tx.financialTransaction.findFirst({
          where: {
            purchaseId,
            kind: FinancialTransactionKind.INCOME,
            professionalUserId: userId,
            voidedAt: null,
          },
          select: { id: true },
        });
        if (already) {
          throw new Error("PURCHASE_INCOME_EXISTS");
        }
      }

      return tx.financialTransaction.create({
        data: {
          professionalUserId: userId,
          kind: kind as FinancialTransactionKind,
          amountCents: resolvedAmountCents,
          occurredAt,
          method: method as FinancialTransactionMethod,
          description: description ? sanitizeText(description) : null,
          patientId: resolvedPatientId,
          purchaseId: purchaseId ?? null,
          serviceSpaceId: resolvedSpaceId,
          expenseNature: resolvedNature,
          category: category ? sanitizeText(category) : null,
          source: (source ?? "MANUAL") as FinancialEntrySource,
        },
        select: { id: true },
      });
    });
    revalidatePath("/dashboard/finances");
    if (resolvedPatientId) {
      revalidatePath(`/dashboard/patients/${resolvedPatientId}`);
    }
    return { success: true, data: { id: row.id } };
  } catch (e) {
    if (e instanceof Error && e.message === "PURCHASE_INCOME_EXISTS") {
      return {
        success: false,
        error: "Esta compra já possui entrada no Consultório Financeiro.",
      };
    }
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002" &&
      kind === "INCOME" &&
      purchaseId
    ) {
      return {
        success: false,
        error: "Esta compra já possui entrada no Consultório Financeiro.",
      };
    }
    throw e;
  }
}

const listTxSchema = z.object({
  start: z.coerce.date(),
  end: z.coerce.date(),
  patientId: z.string().min(1).optional(),
  /** "all" ou id do espaço — visão consolidada vs filtrada. */
  serviceSpaceId: z.string().min(1).optional(),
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
      category: string | null;
      canVoid: boolean;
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
  const { start, end, patientId, serviceSpaceId } = parsed.data;
  if (end.getTime() <= start.getTime()) {
    return { success: false, error: "Intervalo de datas inválido." };
  }

  if (patientId) {
    const own = await assertPatientOwnedByProfessional(patientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
  }

  const spaceFilter = parseServiceSpaceViewParam(serviceSpaceId);
  const spaceClause = serviceSpaceWhere(spaceFilter);

  // ADMIN: extrato completo. MEMBER: só INCOME de pacientes no seu escopo (não relatório global).
  const where: Prisma.FinancialTransactionWhereInput = {
    professionalUserId: userId,
    occurredAt: { gte: start, lte: end },
    voidedAt: null,
    ...(spaceClause ?? {}),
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
      category: true,
      fiscalExportStatus: true,
      fiscalDocument: { select: { status: true } },
    },
  });

  const canVoidAsAdmin = role === "ADMIN";
  return {
    success: true,
    data: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      amountCents: r.amountCents,
      occurredAt: r.occurredAt,
      method: r.method,
      description: r.description,
      patientId: r.patientId,
      purchaseId: r.purchaseId,
      category: r.category,
      canVoid:
        canVoidAsAdmin &&
        r.fiscalDocument?.status !== "ISSUED" &&
        r.fiscalDocument?.status !== "QUEUED" &&
        r.fiscalDocument?.status !== "PROCESSING",
    })),
  };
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
      /** Há pelo menos uma entrada INCOME ligada a esta compra no Consultório Financeiro. */
      hasIncomePayment: boolean;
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
      transactions: {
        where: { kind: FinancialTransactionKind.INCOME, voidedAt: null },
        select: { id: true },
        take: 1,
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
      hasIncomePayment: p.transactions.length > 0,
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
  serviceSpaceId: z.string().min(1).nullable().optional(),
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
  const {
    id,
    name,
    amountCents,
    category,
    method,
    frequency,
    anchorDay,
    notes,
    active,
    serviceSpaceId,
  } = parsed.data;

  if (id) {
    const existing = await prisma.recurringExpense.findFirst({
      where: { id, professionalUserId: userId },
      select: { id: true, serviceSpaceId: true },
    });
    if (!existing) {
      return { success: false, error: "Despesa fixa não encontrada." };
    }
    const spaceCheck = await assertServiceSpaceOwned(
      serviceSpaceId === undefined ? undefined : serviceSpaceId,
      userId,
      {
        allowInactive:
          serviceSpaceId != null && existing.serviceSpaceId === serviceSpaceId,
      },
    );
    if (!spaceCheck.ok) return { success: false, error: spaceCheck.error };

    await prisma.recurringExpense.update({
      where: { id },
      data: {
        name: sanitizeText(name),
        amountCents,
        category: category ? sanitizeText(category) : null,
        method: (method ?? "OTHER") as FinancialTransactionMethod,
        frequency: (frequency ?? "MONTHLY") as RecurringExpenseFrequency,
        anchorDay: anchorDay ?? 1,
        notes: notes ? sanitizeText(notes) : null,
        ...(active !== undefined ? { active } : {}),
        ...(serviceSpaceId !== undefined ? { serviceSpaceId: spaceCheck.spaceId } : {}),
      },
    });
    revalidatePath("/dashboard/finances");
    return { success: true, data: { id } };
  }

  const spaceCheck = await assertServiceSpaceOwned(
    serviceSpaceId === undefined ? undefined : serviceSpaceId,
    userId,
  );
  if (!spaceCheck.ok) return { success: false, error: spaceCheck.error };

  const row = await prisma.recurringExpense.create({
    data: {
      professionalUserId: userId,
      name: sanitizeText(name),
      amountCents,
      category: category ? sanitizeText(category) : null,
      method: (method ?? "OTHER") as FinancialTransactionMethod,
      frequency: (frequency ?? "MONTHLY") as RecurringExpenseFrequency,
      anchorDay: anchorDay ?? 1,
      notes: notes ? sanitizeText(notes) : null,
      active: active ?? true,
      serviceSpaceId: spaceCheck.spaceId,
    },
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
      serviceSpaceId: string | null;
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
      serviceSpaceId: true,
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

export async function getFinancePeriodReport(
  input: unknown,
): Promise<ClinicFinanceActionResult<FinancePeriodReport>> {
  const admin = await requireFinanceAdmin();
  if (!admin.ok) {
    return { success: false, error: admin.error };
  }
  return getFinancePeriodReportForUser(admin.userId, input);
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


const consumePurchaseSessionsByDatesSchema = z.object({
  purchaseId: z.string().min(1),
  dates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use yyyy-mm-dd)."))
    .min(1)
    .max(200),
});

/**
 * Baixa em lote sessões PENDING de uma compra existente nas datas informadas (áudio/UI).
 * Consome na ordem das datas; uma sessão PENDING por data.
 */
export async function consumePatientPurchaseSessionsByDates(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ consumed: number; skipped: number }>> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) {
    return { success: false, error: access.error };
  }
  const userId = access.userId;

  const role = await getFinanceAccessRole();
  if (role === "DENIED") {
    return { success: false, error: "Selecione o perfil profissional para continuar." };
  }

  const parsed = consumePurchaseSessionsByDatesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }

  const uniqueDates = [...new Set(parsed.data.dates)].sort();
  for (const ymd of uniqueDates) {
    const at = new Date(`${ymd}T12:00:00`);
    if (at.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
      return { success: false, error: `A data ${ymd} não pode estar no futuro.` };
    }
  }

  const purchase = await prisma.patientServicePurchase.findFirst({
    where: { id: parsed.data.purchaseId, professionalUserId: userId },
    select: { id: true, patientId: true },
  });
  if (!purchase) {
    return { success: false, error: "Compra não encontrada." };
  }

  const own = await assertPatientOwnedByProfessional(purchase.patientId, userId);
  if (!own.ok) {
    return { success: false, error: own.error };
  }

  if (role === "MEMBER") {
    // MEMBER pode baixar sessões de pacientes no escopo (mesma regra do consumo manual).
  }

  const dates = uniqueDates.map((ymd) => new Date(`${ymd}T12:00:00`));
  const r = await consumePurchaseSessionsByDates({
    purchaseId: purchase.id,
    professionalUserId: userId,
    dates,
    assertPatientAccess: async (patientId) => {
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

  revalidatePath(`/dashboard/patients/${purchase.patientId}`);
  revalidatePath("/dashboard/finances");
  return { success: true, data: { consumed: r.consumed, skipped: r.skipped } };
}

const voidTxSchema = z.object({
  transactionId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
});

/**
 * Estorna um lançamento (soft void). ADMIN only.
 * Bloqueia se houver NFS-e emitida/em fila. Libera nova cobrança da compra.
 */
export async function voidFinancialTransaction(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ id: string }>> {
  const admin = await requireFinanceAdmin();
  if (!admin.ok) return { success: false, error: admin.error };
  const userId = admin.userId;

  const parsed = voidTxSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" ") || "Dados inválidos.",
    };
  }

  // Transação: revalida NFS-e + limpa appointmentId (único) no mesmo write.
  try {
    const voided = await prisma.$transaction(async (db) => {
      const tx = await db.financialTransaction.findFirst({
        where: { id: parsed.data.transactionId, professionalUserId: userId },
        select: {
          id: true,
          voidedAt: true,
          patientId: true,
          appointmentId: true,
          fiscalDocument: { select: { status: true } },
        },
      });
      if (!tx) throw new Error("NOT_FOUND");
      if (tx.voidedAt) throw new Error("ALREADY_VOIDED");

      const nfse = tx.fiscalDocument?.status;
      if (nfse === "ISSUED" || nfse === "QUEUED" || nfse === "PROCESSING") {
        throw new Error("NFSE_BLOCK");
      }

      await db.financialTransaction.update({
        where: { id: tx.id },
        data: {
          voidedAt: new Date(),
          voidReason: sanitizeText(parsed.data.reason),
          // Libera o @unique appointmentId para nova receita na mesma marcação.
          appointmentId: null,
        },
      });
      return { id: tx.id, patientId: tx.patientId };
    });

    revalidatePath("/dashboard/finances");
    if (voided.patientId) revalidatePath(`/dashboard/patients/${voided.patientId}`);
    return { success: true, data: { id: voided.id } };
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    if (code === "NOT_FOUND") return { success: false, error: "Lançamento não encontrado." };
    if (code === "ALREADY_VOIDED") return { success: false, error: "Lançamento já estornado." };
    if (code === "NFSE_BLOCK") {
      return {
        success: false,
        error:
          "Há NFS-e ligada a esta receita. Cancele a nota fiscal antes de estornar o lançamento.",
      };
    }
    throw e;
  }
}

const updateTxMetaSchema = z.object({
  transactionId: z.string().min(1),
  description: z.string().max(2000).optional(),
  method: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]).optional(),
  category: z.string().trim().max(120).optional(),
});

/**
 * Edição controlada: só metadados (descrição, método, categoria). Sem alterar valor.
 */
export async function updateFinancialTransactionMeta(
  input: unknown,
): Promise<ClinicFinanceActionResult<{ id: string }>> {
  const admin = await requireFinanceAdmin();
  if (!admin.ok) return { success: false, error: admin.error };
  const userId = admin.userId;

  const parsed = updateTxMetaSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Dados inválidos." };
  }
  if (
    parsed.data.description === undefined &&
    parsed.data.method === undefined &&
    parsed.data.category === undefined
  ) {
    return { success: false, error: "Nada para atualizar." };
  }

  const tx = await prisma.financialTransaction.findFirst({
    where: { id: parsed.data.transactionId, professionalUserId: userId, voidedAt: null },
    select: { id: true, patientId: true },
  });
  if (!tx) return { success: false, error: "Lançamento não encontrado." };

  await prisma.financialTransaction.update({
    where: { id: tx.id },
    data: {
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description ? sanitizeText(parsed.data.description) : null }
        : {}),
      ...(parsed.data.method ? { method: parsed.data.method as FinancialTransactionMethod } : {}),
      ...(parsed.data.category !== undefined
        ? { category: parsed.data.category ? sanitizeText(parsed.data.category) : null }
        : {}),
    },
  });

  revalidatePath("/dashboard/finances");
  if (tx.patientId) revalidatePath(`/dashboard/patients/${tx.patientId}`);
  return { success: true, data: { id: tx.id } };
}

const pendingPaymentsSchema = z.object({
  patientId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  serviceSpaceId: z.string().min(1).optional(),
});

/**
 * Compras sem entrada INCOME activa (pagamento pendente).
 * ADMIN: todos; MEMBER: só pacientes no escopo.
 */
export async function listPendingPaymentPurchases(
  input: unknown = {},
): Promise<
  ClinicFinanceActionResult<
    Array<{
      purchaseId: string;
      patientId: string;
      patientName: string;
      serviceName: string;
      agreedPriceCents: number;
      purchasedAt: Date;
      collectHref: string;
    }>
  >
> {
  const access = await requireOfficeFinanceUser();
  if (!access.ok) return { success: false, error: access.error };
  const userId = access.userId;
  const role = await getFinanceAccessRole();
  if (role === "DENIED") {
    return { success: false, error: PROFILE_REQUIRED_ERROR };
  }

  const parsed = pendingPaymentsSchema.safeParse(input ?? {});
  if (!parsed.success) return { success: false, error: "Filtro inválido." };
  const limit = parsed.data.limit ?? 40;

  let patientFilter: Prisma.PatientServicePurchaseWhereInput["patientId"] = undefined;
  if (parsed.data.patientId) {
    const own = await assertPatientOwnedByProfessional(parsed.data.patientId, userId);
    if (!own.ok) return { success: false, error: own.error };
    patientFilter = parsed.data.patientId;
  } else if (role === "MEMBER") {
    const scope = await getPatientAccessScope();
    if (!scope || scope.denied || !scope.activeIntraUser) {
      return { success: false, error: PROFILE_REQUIRED_ERROR };
    }
    const scoped = await prisma.patient.findMany({
      where: buildPatientScopeWhere({
        tenantId: scope.tenantId,
        activeIntraUser: scope.activeIntraUser,
      }),
      select: { id: true },
    });
    patientFilter = { in: scoped.map((p) => p.id) };
  }

  const spaceFilter = parseServiceSpaceViewParam(parsed.data.serviceSpaceId);
  const spaceClause = serviceSpaceWhere(spaceFilter, { includeGeneral: false });

  const purchases = await prisma.patientServicePurchase.findMany({
    where: {
      professionalUserId: userId,
      ...(patientFilter ? { patientId: patientFilter } : {}),
      ...(spaceClause ?? {}),
      transactions: {
        none: { kind: FinancialTransactionKind.INCOME, voidedAt: null },
      },
    },
    orderBy: { purchasedAt: "desc" },
    take: limit,
    select: {
      id: true,
      agreedPriceCents: true,
      purchasedAt: true,
      patientId: true,
      patient: { select: { name: true } },
      service: { select: { name: true } },
    },
  });

  return {
    success: true,
    data: purchases.map((p) => ({
      purchaseId: p.id,
      patientId: p.patientId,
      patientName: p.patient.name,
      serviceName: p.service.name,
      agreedPriceCents: p.agreedPriceCents,
      purchasedAt: p.purchasedAt,
      collectHref: buildFinanceDeepLink({
        tab: "registrar",
        patientId: p.patientId,
        purchaseId: p.id,
        action: "collect",
      }),
    })),
  };
}
