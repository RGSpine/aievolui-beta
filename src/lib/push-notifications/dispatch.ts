import { AppointmentStatus, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { prisma } from "@/lib/prisma";
import {
  professionalActionsStoredSchema,
  type ProfessionalActionItem,
} from "@/lib/evolution-artifacts";
import { sendPushIfNotDelivered } from "@/lib/web-push/send";

function pendingItems(stored: unknown): ProfessionalActionItem[] {
  const parsed = professionalActionsStoredSchema.safeParse(stored);
  if (!parsed.success) return [];
  return parsed.data.items.filter((i) => i.completed !== true);
}

type ActionItemsSummary = {
  count: number;
  patients: Set<string>;
  sample: string;
  patientId: string;
};

async function summarizePendingActionItemsForUser(
  userId: string,
): Promise<ActionItemsSummary | null> {
  const evolutions = await prisma.evolution.findMany({
    where: {
      professionalActions: { not: Prisma.DbNull },
      patient: { userId },
    },
    select: {
      professionalActions: true,
      patient: { select: { id: true, name: true } },
    },
    orderBy: { date: "desc" },
  });

  const latestByPatient = new Map<string, (typeof evolutions)[number]>();
  for (const evo of evolutions) {
    if (!latestByPatient.has(evo.patient.id)) {
      latestByPatient.set(evo.patient.id, evo);
    }
  }

  let count = 0;
  const patients = new Set<string>();
  let sample = "";
  let patientId = "";

  for (const evo of latestByPatient.values()) {
    const items = pendingItems(evo.professionalActions);
    if (items.length === 0) continue;
    count += items.length;
    patients.add(evo.patient.name);
    if (!sample) {
      sample = items[0]!.label;
      patientId = evo.patient.id;
    }
  }

  if (count === 0) return null;
  return { count, patients, sample, patientId };
}

async function dispatchActionItemDigestForUser(
  userId: string,
  dedupeKey: string,
  title = "Pontos de ação pendentes",
): Promise<boolean> {
  const summary = await summarizePendingActionItemsForUser(userId);
  if (!summary) return false;

  return sendPushIfNotDelivered({
    userId,
    dedupeKey,
    kind: "action_item_digest",
    payload: {
      title,
      body: `${summary.count} ação(ões) em ${summary.patients.size} paciente(s). Ex.: ${summary.sample}`,
      url: `/dashboard/patients/${summary.patientId}#evolucao-artifacts`,
      tag: `action-digest-${dedupeKey}`,
    },
  });
}

/**
 * Ao ativar push: notifica action points e consultas já existentes (uma vez por usuário).
 */
export async function dispatchUserPushBackfill(userId: string): Promise<{
  actionItems: boolean;
  appointments: boolean;
}> {
  const actionItems = await dispatchActionItemDigestForUser(
    userId,
    "action-item:backfill",
    "Você tem pontos de ação pendentes",
  );

  const now = DateTime.now().setZone("America/Sao_Paulo");
  const upcoming = await prisma.appointment.findMany({
    where: {
      professionalUserId: userId,
      status: AppointmentStatus.SCHEDULED,
      startAt: {
        gte: now.toJSDate(),
        lte: now.plus({ days: 7 }).toJSDate(),
      },
    },
    select: {
      startAt: true,
      timezoneAtBooking: true,
      patient: { select: { name: true } },
    },
    orderBy: { startAt: "asc" },
    take: 20,
  });

  let appointments = false;
  if (upcoming.length > 0) {
    const next = upcoming[0]!;
    const tz = next.timezoneAtBooking || "America/Sao_Paulo";
    const start = DateTime.fromJSDate(next.startAt, { zone: tz });
    const timeLabel = start.toFormat("dd/MM 'às' HH:mm");
    const body =
      upcoming.length === 1
        ? `${next.patient.name} — ${timeLabel}`
        : `Próxima: ${next.patient.name} (${timeLabel}). Mais ${upcoming.length - 1} consulta(s) nos próximos 7 dias.`;

    appointments = await sendPushIfNotDelivered({
      userId,
      dedupeKey: "appointment:backfill-summary",
      kind: "appointment_backfill",
      payload: {
        title: "Consultas agendadas",
        body: body.slice(0, 500),
        url: "/dashboard/agenda",
        tag: "appointment-backfill-summary",
      },
    });
  }

  return { actionItems, appointments };
}

/** Notifica imediatamente quando uma evolução gera novos action points. */
export async function notifyNewProfessionalActionsFromEvolution(input: {
  userId: string;
  evolutionId: string;
  patientId: string;
  patientName: string;
  professionalActions: unknown;
}): Promise<void> {
  const items = pendingItems(input.professionalActions);
  if (items.length === 0) return;

  const high = items.filter((i) => i.priority === "high").length;
  const title =
    items.length === 1
      ? "Novo ponto de ação clínico"
      : `${items.length} novos pontos de ação`;

  const preview = items
    .slice(0, 2)
    .map((i) => i.label)
    .join(" · ");

  const body = high > 0
    ? `${input.patientName}: ${preview} (${high} prioridade alta)`
    : `${input.patientName}: ${preview}`;

  await sendPushIfNotDelivered({
    userId: input.userId,
    dedupeKey: `action-item:new:${input.evolutionId}`,
    kind: "action_item_new",
    payload: {
      title,
      body: body.slice(0, 500),
      url: `/dashboard/patients/${input.patientId}#evolucao-artifacts`,
      tag: `action-item-${input.evolutionId}`,
    },
  });
}

/**
 * Aviso (push) quando o plano do paciente chega a 2 ou 1 sessão restante.
 * Dedupe por compra + restante — Intra Users compartilham a conta do tenant.
 */
export async function notifyPackageNearEnd(input: {
  userId: string;
  purchaseId: string;
  patientId: string;
  patientName?: string | null;
  serviceName?: string | null;
  pendingRemaining: number;
  sessionCount: number;
}): Promise<boolean> {
  const { isPackageApproachingEnd, formatPackageNearEndWarning } = await import(
    "@/lib/finance/evolution-session-consumption"
  );
  if (
    !isPackageApproachingEnd({
      pendingRemaining: input.pendingRemaining,
      sessionCount: input.sessionCount,
    })
  ) {
    return false;
  }

  const body =
    formatPackageNearEndWarning({
      pendingRemaining: input.pendingRemaining,
      sessionCount: input.sessionCount,
      serviceName: input.serviceName ?? undefined,
      patientName: input.patientName ?? undefined,
    }) ??
    `Restam ${input.pendingRemaining} sessão(ões) no plano.`;

  const title =
    input.pendingRemaining === 1
      ? "Última sessão do plano"
      : "Plano perto do fim";

  return sendPushIfNotDelivered({
    userId: input.userId,
    dedupeKey: `package-ending:${input.purchaseId}:${input.pendingRemaining}`,
    kind: "package_near_end",
    payload: {
      title,
      body: body.slice(0, 500),
      url: `/dashboard/patients/${input.patientId}?tab=services`,
      tag: `package-ending-${input.purchaseId}-${input.pendingRemaining}`,
    },
  });
}

/** Dispara push se o summary pós-consumo indicar proximidade do fim. */
export async function maybeNotifyPackageNearEndFromConsumption(input: {
  userId: string;
  summary: {
    consumed?: boolean;
    purchaseId?: string;
    patientId?: string;
    patientName?: string;
    serviceName?: string;
    pendingRemaining?: number;
    sessionCount?: number;
  };
}): Promise<void> {
  const s = input.summary;
  if (
    !s.consumed ||
    !s.purchaseId ||
    !s.patientId ||
    s.pendingRemaining == null ||
    s.sessionCount == null
  ) {
    return;
  }
  await notifyPackageNearEnd({
    userId: input.userId,
    purchaseId: s.purchaseId,
    patientId: s.patientId,
    patientName: s.patientName,
    serviceName: s.serviceName,
    pendingRemaining: s.pendingRemaining,
    sessionCount: s.sessionCount,
  });
}

/** Resumo diário de action points pendentes (cron matinal). */
export async function dispatchDailyActionItemDigest(): Promise<number> {
  const todayKey = DateTime.now().setZone("America/Sao_Paulo").toFormat("yyyy-MM-dd");

  const owners = await prisma.patient.findMany({
    where: {
      evolutions: {
        some: { professionalActions: { not: Prisma.DbNull } },
      },
    },
    select: { userId: true },
    distinct: ["userId"],
  });

  let dispatched = 0;
  for (const { userId } of owners) {
    if (!userId) continue;
    const sent = await dispatchActionItemDigestForUser(
      userId,
      `action-item:digest:${todayKey}`,
    );
    if (sent) dispatched += 1;
  }

  return dispatched;
}

export async function dispatchAppointmentReminders(): Promise<number> {
  const now = DateTime.now().setZone("America/Sao_Paulo");
  const windowEnd = now.plus({ hours: 25 });
  const appointments = await prisma.appointment.findMany({
    where: {
      status: AppointmentStatus.SCHEDULED,
      startAt: { gte: now.toJSDate(), lte: windowEnd.toJSDate() },
    },
    select: {
      id: true,
      startAt: true,
      title: true,
      timezoneAtBooking: true,
      patient: { select: { name: true } },
      professionalUserId: true,
    },
  });

  let dispatched = 0;

  for (const appt of appointments) {
    const tz = appt.timezoneAtBooking || "America/Sao_Paulo";
    const start = DateTime.fromJSDate(appt.startAt, { zone: tz });
    const minutesUntil = start.diff(now, "minutes").minutes;
    const patientName = appt.patient.name;
    const timeLabel = start.toFormat("dd/MM 'às' HH:mm");
    const baseUrl = `/dashboard/agenda`;

    const windows: { key: "24h" | "soon" | "1h"; min: number; max: number; title: string; body: string }[] = [
      {
        key: "24h",
        min: 23 * 60,
        max: 24 * 60 + 15,
        title: "Consulta amanhã",
        body: `${patientName} — ${timeLabel}${appt.title ? ` (${appt.title})` : ""}`,
      },
      {
        key: "soon",
        // Com cron externo a cada ~30 min: “em breve” = 2–4 h antes (evita spam cedo).
        min: 2 * 60,
        max: 4 * 60,
        title: "Consulta em breve",
        body: `${patientName} — ${timeLabel}${appt.title ? ` (${appt.title})` : ""}`,
      },
      {
        key: "1h",
        // Cron a cada ~30 min: janela ≥ intervalo (+ folga). 50–70 min (20) falhava entre runs.
        min: 45,
        max: 90,
        title: "Consulta em cerca de 1 hora",
        body: `${patientName} às ${start.toFormat("HH:mm")}${appt.title ? ` — ${appt.title}` : ""}`,
      },
    ];

    for (const w of windows) {
      if (minutesUntil < w.min || minutesUntil > w.max) continue;
      const sent = await sendPushIfNotDelivered({
        userId: appt.professionalUserId,
        dedupeKey: `appointment:${appt.id}:${w.key}`,
        kind: "appointment_reminder",
        payload: {
          title: w.title,
          body: w.body.slice(0, 500),
          url: baseUrl,
          tag: `appointment-${appt.id}-${w.key}`,
        },
      });
      if (sent) dispatched += 1;
    }
  }

  return dispatched;
}

export async function runPushNotificationDispatch(): Promise<{
  actionDigests: number;
  appointmentReminders: number;
}> {
  const hourBrt = DateTime.now().setZone("America/Sao_Paulo").hour;
  const actionDigests = hourBrt === 8 ? await dispatchDailyActionItemDigest() : 0;
  const appointmentReminders = await dispatchAppointmentReminders();
  return { actionDigests, appointmentReminders };
}
