import { AppointmentStatus, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { prisma } from "@/lib/prisma";
import {
  professionalActionsStoredSchema,
  type ProfessionalActionItem,
} from "@/lib/evolution-artifacts";

export type DashboardNotificationKind = "action_item" | "appointment" | "system";

export type DashboardNotificationItem = {
  id: string;
  kind: DashboardNotificationKind;
  title: string;
  body: string;
  href: string;
  /** ISO — usado para ordenar (mais urgente primeiro). */
  sortAt: string;
  priority?: "high" | "medium" | "low";
};

export type DashboardNotificationsFeed = {
  items: DashboardNotificationItem[];
  /** Contagem para o badge do sino. */
  count: number;
};

function pendingActionItems(stored: unknown): ProfessionalActionItem[] {
  const parsed = professionalActionsStoredSchema.safeParse(stored);
  if (!parsed.success) return [];
  return parsed.data.items.filter((i) => i.completed !== true);
}

/**
 * Inbox unificado: pontos de ação pendentes + consultas do dia / próximas 24h.
 */
export async function buildDashboardNotificationsFeed(
  userId: string,
): Promise<DashboardNotificationsFeed> {
  const now = DateTime.now().setZone("America/Sao_Paulo");
  const dayEnd = now.endOf("day");
  const windowEnd = now.plus({ hours: 24 });

  const [evolutions, appointments, pushSubs] = await Promise.all([
    prisma.evolution.findMany({
      where: {
        professionalActions: { not: Prisma.DbNull },
        patient: { userId },
      },
      select: {
        id: true,
        date: true,
        professionalActions: true,
        patient: { select: { id: true, name: true } },
      },
      orderBy: { date: "desc" },
      take: 80,
    }),
    prisma.appointment.findMany({
      where: {
        professionalUserId: userId,
        status: AppointmentStatus.SCHEDULED,
        startAt: {
          gte: now.toJSDate(),
          lte: windowEnd.toJSDate(),
        },
      },
      select: {
        id: true,
        startAt: true,
        title: true,
        timezoneAtBooking: true,
        patient: { select: { id: true, name: true } },
      },
      orderBy: { startAt: "asc" },
      take: 20,
    }),
    prisma.pushSubscription.count({ where: { userId } }),
  ]);

  const items: DashboardNotificationItem[] = [];

  const latestByPatient = new Map<string, (typeof evolutions)[number]>();
  for (const evo of evolutions) {
    if (!latestByPatient.has(evo.patient.id)) {
      latestByPatient.set(evo.patient.id, evo);
    }
  }

  for (const evo of latestByPatient.values()) {
    const pending = pendingActionItems(evo.professionalActions);
    if (pending.length === 0) continue;

    const high = pending.filter((i) => i.priority === "high").length;
    const sample = pending
      .slice(0, 2)
      .map((i) => i.label)
      .join(" · ");

    items.push({
      id: `action:${evo.patient.id}:${evo.id}`,
      kind: "action_item",
      title:
        pending.length === 1
          ? `Ponto de ação — ${evo.patient.name}`
          : `${pending.length} pontos de ação — ${evo.patient.name}`,
      body: high > 0 ? `${sample} (${high} alta prioridade)` : sample,
      href: `/dashboard/patients/${evo.patient.id}#evolucao-artifacts`,
      sortAt: evo.date.toISOString(),
      priority: high > 0 ? "high" : "medium",
    });
  }

  for (const appt of appointments) {
    const tz = appt.timezoneAtBooking || "America/Sao_Paulo";
    const start = DateTime.fromJSDate(appt.startAt, { zone: tz });
    const isToday = start <= dayEnd;
    const minutesUntil = Math.round(start.diff(now, "minutes").minutes);
    const timeLabel = start.toFormat("HH:mm");
    const dateLabel = isToday ? "hoje" : start.toFormat("dd/MM");

    let title = `Consulta ${dateLabel} às ${timeLabel}`;
    if (minutesUntil <= 70 && minutesUntil >= 0) {
      title = `Consulta em ~${Math.max(1, minutesUntil)} min`;
    }

    items.push({
      id: `appointment:${appt.id}`,
      kind: "appointment",
      title,
      body: `${appt.patient.name}${appt.title ? ` — ${appt.title}` : ""}`,
      href: "/dashboard/agenda",
      sortAt: appt.startAt.toISOString(),
      priority: minutesUntil <= 70 ? "high" : isToday ? "medium" : "low",
    });
  }

  if (pushSubs === 0) {
    items.push({
      id: "system:push-opt-in",
      kind: "system",
      title: "Ative as notificações push",
      body: "Receba lembretes de pontos de ação e da agenda mesmo com o app fechado.",
      href: "/dashboard/profile#notificacoes-push",
      sortAt: now.toUTC().toISO() ?? now.toJSDate().toISOString(),
      priority: "low",
    });
  }

  const priorityRank = { high: 0, medium: 1, low: 2 } as const;
  items.sort((a, b) => {
    const pa = priorityRank[a.priority ?? "low"];
    const pb = priorityRank[b.priority ?? "low"];
    if (pa !== pb) return pa - pb;
    // Ações: mais recentes primeiro; agenda: mais próximas primeiro
    if (a.kind === "appointment" && b.kind === "appointment") {
      return a.sortAt.localeCompare(b.sortAt);
    }
    return b.sortAt.localeCompare(a.sortAt);
  });

  const capped = items.slice(0, 25);
  const count = capped.filter((i) => i.kind !== "system").length;

  return { items: capped, count };
}
