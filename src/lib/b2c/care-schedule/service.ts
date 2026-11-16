import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { parseCareContext } from "@/lib/b2c/care-context";
import { planCareScheduleForProfile } from "./sync";
import type {
  CareScheduleItemView,
  CareScheduleKind,
  CareScheduleStatus,
} from "./types";

const ITEM_SELECT = {
  id: true,
  kind: true,
  title: true,
  description: true,
  dueAt: true,
  windowStart: true,
  windowEnd: true,
  status: true,
  completedAt: true,
  source: true,
  referenceCode: true,
} as const;

function toView(row: {
  id: string;
  kind: CareScheduleKind;
  title: string;
  description: string | null;
  dueAt: Date | null;
  windowStart: Date | null;
  windowEnd: Date | null;
  status: CareScheduleStatus;
  completedAt: Date | null;
  source: string;
  referenceCode: string | null;
}): CareScheduleItemView {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    dueAt: row.dueAt ? row.dueAt.toISOString().slice(0, 10) : null,
    windowStart: row.windowStart
      ? row.windowStart.toISOString().slice(0, 10)
      : null,
    windowEnd: row.windowEnd ? row.windowEnd.toISOString().slice(0, 10) : null,
    status: row.status,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    source: row.source,
    referenceCode: row.referenceCode,
  };
}

export async function listCareSchedule(
  healthProfileId: string,
  options?: { includeDone?: boolean; take?: number },
): Promise<CareScheduleItemView[]> {
  const rows = await prisma.careScheduleItem.findMany({
    where: {
      healthProfileId,
      ...(options?.includeDone ? {} : { status: { not: "SKIPPED" } }),
    },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    take: options?.take ?? 200,
    select: ITEM_SELECT,
  });
  return rows.map(toView);
}

export type SyncCareScheduleResult = {
  created: number;
  skipped: number;
  providers: string[];
};

/**
 * Sincroniza o cronograma com os providers de referência.
 * Idempotente: usa (healthProfileId, referenceCode) único; itens já existentes
 * (inclusive concluídos ou editados) são preservados.
 */
export async function syncCareScheduleFromProviders(
  healthProfileId: string,
  now: Date = new Date(),
): Promise<SyncCareScheduleResult> {
  const profile = await prisma.healthProfile.findUnique({
    where: { id: healthProfileId },
    select: { dateOfBirth: true, relationship: true, careContext: true },
  });
  if (!profile) return { created: 0, skipped: 0, providers: [] };

  const plan = planCareScheduleForProfile({
    relationship: profile.relationship,
    dateOfBirth: profile.dateOfBirth,
    careContext: parseCareContext(profile.careContext),
    now,
  });
  if (plan.length === 0) return { created: 0, skipped: 0, providers: [] };

  const existing = await prisma.careScheduleItem.findMany({
    where: {
      healthProfileId,
      referenceCode: { in: plan.map((p) => p.referenceCode) },
    },
    select: { referenceCode: true },
  });
  const existingCodes = new Set(
    existing.map((row) => row.referenceCode).filter((v): v is string => !!v),
  );

  const toCreate = plan.filter((p) => !existingCodes.has(p.referenceCode));
  if (toCreate.length > 0) {
    await prisma.careScheduleItem.createMany({
      data: toCreate.map((item) => ({
        healthProfileId,
        kind: item.kind,
        title: sanitizeText(item.title).slice(0, 200),
        description: item.description
          ? sanitizeText(item.description).slice(0, 1000)
          : null,
        dueAt: item.dueAt,
        windowStart: item.windowStart,
        windowEnd: item.windowEnd,
        source: "reference_calendar",
        referenceCode: item.referenceCode,
        metadata: (item.metadata ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
      })),
      skipDuplicates: true,
    });
  }

  return {
    created: toCreate.length,
    skipped: plan.length - toCreate.length,
    providers: [...new Set(plan.map((p) => p.providerId))],
  };
}

export async function setCareScheduleItemStatus(params: {
  healthProfileId: string;
  itemId: string;
  status: CareScheduleStatus;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const item = await prisma.careScheduleItem.findFirst({
    where: { id: params.itemId, healthProfileId: params.healthProfileId },
    select: { id: true },
  });
  if (!item) return { ok: false, error: "Item do cronograma não encontrado." };

  await prisma.careScheduleItem.update({
    where: { id: item.id },
    data: {
      status: params.status,
      completedAt: params.status === "DONE" ? new Date() : null,
    },
  });
  return { ok: true };
}

/** Próximos itens pendentes com vencimento a partir de hoje. */
export async function listUpcomingCareItems(
  healthProfileId: string,
  take = 5,
  now: Date = new Date(),
): Promise<CareScheduleItemView[]> {
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const rows = await prisma.careScheduleItem.findMany({
    where: {
      healthProfileId,
      status: "PENDING",
      OR: [{ dueAt: null }, { dueAt: { gte: today } }],
    },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    take,
    select: ITEM_SELECT,
  });
  return rows.map(toView);
}

/** Bloco de texto para o assessor (R0 e prompts). */
export function formatCareScheduleBlock(items: CareScheduleItemView[]): string {
  if (items.length === 0) return "(Sem itens no cronograma.)";
  return items
    .map((item, index) => {
      const when = item.dueAt
        ? new Date(`${item.dueAt}T12:00:00.000Z`).toLocaleDateString("pt-BR")
        : "sem data";
      const status =
        item.status === "DONE"
          ? "feito"
          : item.status === "SKIPPED"
            ? "ignorado"
            : "pendente";
      return `${index + 1}. [${item.kind} · ${status} · ${when}] ${item.title}${
        item.description ? ` — ${item.description.slice(0, 160)}` : ""
      }`;
    })
    .join("\n");
}
