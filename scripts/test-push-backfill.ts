/**
 * Testa backfill de push (action points + agenda) para dados já existentes.
 * Uso: npx tsx scripts/test-push-backfill.ts [userId opcional]
 */
import { AppointmentStatus, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { prisma } from "../src/lib/prisma";
import { dispatchUserPushBackfill } from "../src/lib/push-notifications/dispatch";
import { isWebPushConfigured } from "../src/lib/web-push/send";
import { professionalActionsStoredSchema } from "../src/lib/evolution-artifacts";

async function findCandidateUserId(): Promise<string | null> {
  const withActions = await prisma.patient.findFirst({
    where: {
      evolutions: {
        some: { professionalActions: { not: Prisma.DbNull } },
      },
    },
    select: { userId: true },
  });
  if (withActions) return withActions.userId;

  const now = new Date();
  const withAppt = await prisma.appointment.findFirst({
    where: {
      status: AppointmentStatus.SCHEDULED,
      startAt: { gte: now },
    },
    select: { professionalUserId: true },
  });
  return withAppt?.professionalUserId ?? null;
}

async function previewUserData(userId: string) {
  const now = DateTime.now().setZone("America/Sao_Paulo");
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

  let pendingCount = 0;
  for (const evo of latestByPatient.values()) {
    const parsed = professionalActionsStoredSchema.safeParse(evo.professionalActions);
    if (!parsed.success) continue;
    pendingCount += parsed.data.items.filter((i) => i.completed !== true).length;
  }

  const upcoming = await prisma.appointment.count({
    where: {
      professionalUserId: userId,
      status: AppointmentStatus.SCHEDULED,
      startAt: {
        gte: now.toJSDate(),
        lte: now.plus({ days: 7 }).toJSDate(),
      },
    },
  });

  const subs = await prisma.pushSubscription.count({ where: { userId } });

  return { pendingCount, upcoming, subs };
}

async function main() {
  const userId = process.argv[2] ?? (await findCandidateUserId());
  if (!userId) {
    console.log("Nenhum usuário com action points ou consultas futuras encontrado.");
    process.exit(0);
  }

  console.log("Web push configurado:", isWebPushConfigured());
  console.log("UserId:", userId);

  const before = await previewUserData(userId);
  console.log("Pré-backfill:", before);

  const result = await dispatchUserPushBackfill(userId);
  console.log("Resultado backfill:", result);

  const deliveries = await prisma.pushNotificationDelivery.findMany({
    where: { userId },
    orderBy: { sentAt: "desc" },
    take: 5,
  });
  console.log(
    "Entregas recentes:",
    deliveries.map((d) => ({ kind: d.kind, dedupeKey: d.dedupeKey })),
  );

  if (before.subs === 0) {
    console.log(
      "\nNota: sem inscrição push ativa — envio real falha, mas a lógica de backfill foi exercitada.",
    );
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
