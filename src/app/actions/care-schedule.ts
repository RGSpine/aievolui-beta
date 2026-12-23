"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import {
  syncCareScheduleFromProviders,
  setCareScheduleItemStatus,
  type CareScheduleItemView,
} from "@/lib/b2c/care-schedule";

function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos.";
}

const syncSchema = z.object({
  healthProfileId: z.string().min(1),
});

export async function syncCareScheduleForActiveProfile(
  raw: unknown,
): Promise<
  | { success: true; data: CareScheduleItemView[] }
  | { success: false; error: string }
> {
  const parsed = syncSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
    scope: "CHECKIN",
  });
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    await syncCareScheduleFromProviders(auth.ctx.healthProfileId);
  } catch (err) {
    console.error("[care-schedule] sync falhou", err);
    return { success: false, error: "Não foi possível gerar o cronograma." };
  }

  const rows = await prisma.careScheduleItem.findMany({
    where: { healthProfileId: auth.ctx.healthProfileId },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    take: 120,
    select: {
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
    },
  });

  revalidatePath("/mapa-saude", "layout");
  return {
    success: true,
    data: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      description: row.description,
      dueAt: row.dueAt ? row.dueAt.toISOString().slice(0, 10) : null,
      windowStart: row.windowStart
        ? row.windowStart.toISOString().slice(0, 10)
        : null,
      windowEnd: row.windowEnd
        ? row.windowEnd.toISOString().slice(0, 10)
        : null,
      status: row.status,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      source: row.source,
      referenceCode: row.referenceCode,
    })),
  };
}

const toggleSchema = z.object({
  healthProfileId: z.string().min(1),
  itemId: z.string().min(1),
  status: z.enum(["PENDING", "DONE", "SKIPPED"]),
});

export async function updateCareScheduleItemStatus(
  raw: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  const parsed = toggleSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
    scope: "CHECKIN",
  });
  if (!auth.ok) return { success: false, error: auth.error };

  const result = await setCareScheduleItemStatus({
    healthProfileId: auth.ctx.healthProfileId,
    itemId: parsed.data.itemId,
    status: parsed.data.status,
  });
  if (!result.ok) return { success: false, error: result.error };

  revalidatePath("/mapa-saude", "layout");
  return { success: true };
}
