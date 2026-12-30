import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { prisma } from "@/lib/prisma";
import {
  healthDayDate,
  healthDayKey,
  toDailyHealthCheckView,
} from "@/lib/b2c/daily-health";
import {
  B2C_WEARABLE_SYNC_RATE_LIMIT,
  wearableSyncSchema,
} from "@/lib/b2c/schemas";
import { firstZodError } from "@/lib/marketplace/schemas";

export const runtime = "nodejs";

/**
 * Complemento opcional do check-in diário.
 * Apps do paciente (Saúde da Apple, Health Connect, Garmin) enviam passos,
 * sono e minutos ativos enquanto a pessoa está autenticada.
 * Não apaga água, Bristol, urina nem atividade informada à mão.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = wearableSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: firstZodError(parsed.error) },
      { status: 400 },
    );
  }

  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
    scope: "CHECKIN",
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = await enforceRateLimit(
    `b2c-wearable:${auth.ctx.authUserId}`,
    B2C_WEARABLE_SYNC_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente em ${rl.resetIn}s.` },
      { status: 429 },
    );
  }

  const dayKey = parsed.data.day ?? healthDayKey();
  const today = healthDayKey();
  const oldest = healthDayKey(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
  if (dayKey > today || dayKey < oldest) {
    return NextResponse.json(
      { error: "O relógio só complementa os últimos 7 dias." },
      { status: 400 },
    );
  }

  const hasMetric =
    parsed.data.steps != null ||
    parsed.data.sleepMinutes != null ||
    parsed.data.activeMinutes != null;
  if (!hasMetric) {
    return NextResponse.json(
      { error: "Envie passos, sono ou minutos ativos." },
      { status: 400 },
    );
  }

  const wearable: {
    wearableSource: string;
    wearableSyncedAt: Date;
    wearableSteps?: number | null;
    wearableSleepMinutes?: number | null;
    wearableActiveMinutes?: number | null;
  } = {
    wearableSource: parsed.data.source,
    wearableSyncedAt: new Date(),
  };
  if (parsed.data.steps !== undefined) wearable.wearableSteps = parsed.data.steps;
  if (parsed.data.sleepMinutes !== undefined) {
    wearable.wearableSleepMinutes = parsed.data.sleepMinutes;
  }
  if (parsed.data.activeMinutes !== undefined) {
    wearable.wearableActiveMinutes = parsed.data.activeMinutes;
  }

  const saved = await prisma.dailyHealthCheck.upsert({
    where: {
      healthProfileId_day: {
        healthProfileId: auth.ctx.healthProfileId,
        day: healthDayDate(dayKey),
      },
    },
    create: {
      healthProfileId: auth.ctx.healthProfileId,
      day: healthDayDate(dayKey),
      ...wearable,
    },
    update: wearable,
    select: {
      day: true,
      waterMl: true,
      sleepMinutes: true,
      sleepQuality: true,
      urineColor: true,
      bristolType: true,
      stoolColor: true,
      activityMinutes: true,
      wearableSource: true,
      wearableSteps: true,
      wearableSleepMinutes: true,
      wearableActiveMinutes: true,
      wearableSyncedAt: true,
    },
  });

  return NextResponse.json({
    success: true,
    check: toDailyHealthCheckView(saved),
  });
}
