/**
 * Audita usuários FREE acima dos limites propostos (10 pacientes, 20 evoluções/mês UTC).
 * Uso: npx tsx scripts/audit-free-plan-usage.ts
 */
import { PrismaClient } from "@prisma/client";
import { isPlatformOwnerEmail } from "../src/lib/plan-limits";

const prisma = new PrismaClient();

const NEW_MAX_PATIENTS = 10;
const NEW_MAX_EVOLUTIONS = 20;

function effectiveEvolutionCountThisMonth(
  evolutionCount: number,
  evolutionCountResetAt: Date | null,
  now: Date,
): number {
  if (
    !evolutionCountResetAt ||
    evolutionCountResetAt.getUTCMonth() !== now.getUTCMonth() ||
    evolutionCountResetAt.getUTCFullYear() !== now.getUTCFullYear()
  ) {
    return 0;
  }
  return evolutionCount;
}

function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function main() {
  const now = new Date();
  const monthStart = monthStartUtc(now);

  const freeUsers = await prisma.user.findMany({
    where: {
      plan: "BASICO",
      isInfluencer: false,
      isBlocked: false,
    },
    select: {
      id: true,
      email: true,
      name: true,
      patientCount: true,
      evolutionCount: true,
      evolutionCountResetAt: true,
      createdAt: true,
      _count: { select: { patients: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const activeFreeUsers = freeUsers.filter((u) => !isPlatformOwnerEmail(u.email));

  const evolutionCountsThisMonth = await prisma.evolution.groupBy({
    by: ["patientId"],
    where: {
      createdAt: { gte: monthStart },
      patient: {
        userId: { in: activeFreeUsers.map((u) => u.id) },
      },
    },
    _count: { _all: true },
  });

  const patientToUser = await prisma.patient.findMany({
    where: { userId: { in: activeFreeUsers.map((u) => u.id) } },
    select: { id: true, userId: true },
  });
  const patientUserMap = new Map(patientToUser.map((p) => [p.id, p.userId]));

  const actualEvolutionsByUser = new Map<string, number>();
  for (const row of evolutionCountsThisMonth) {
    const userId = patientUserMap.get(row.patientId);
    if (!userId) continue;
    actualEvolutionsByUser.set(
      userId,
      (actualEvolutionsByUser.get(userId) ?? 0) + row._count._all,
    );
  }

  type Row = {
    email: string | null;
    name: string | null;
    patientCountField: number;
    actualPatients: number;
    effectivePatients: number;
    counterEvolutions: number;
    actualEvolutionsMonth: number;
    effectiveEvolutions: number;
    overPatients: boolean;
    overEvolutions: boolean;
  };

  const rows: Row[] = activeFreeUsers.map((u) => {
    const actualPatients = u._count.patients;
    const effectivePatients = Math.max(u.patientCount, actualPatients);
    const counterEvolutions = effectiveEvolutionCountThisMonth(
      u.evolutionCount,
      u.evolutionCountResetAt,
      now,
    );
    const actualEvolutionsMonth = actualEvolutionsByUser.get(u.id) ?? 0;
    const effectiveEvolutions = Math.max(counterEvolutions, actualEvolutionsMonth);

    return {
      email: u.email,
      name: u.name,
      patientCountField: u.patientCount,
      actualPatients,
      effectivePatients,
      counterEvolutions,
      actualEvolutionsMonth,
      effectiveEvolutions,
      overPatients: effectivePatients > NEW_MAX_PATIENTS,
      overEvolutions: effectiveEvolutions > NEW_MAX_EVOLUTIONS,
    };
  });

  const overPatients = rows.filter((r) => r.overPatients);
  const overEvolutions = rows.filter((r) => r.overEvolutions);
  const overEither = rows.filter((r) => r.overPatients || r.overEvolutions);

  console.log("=== Auditoria plano BASICO (limites propostos) ===");
  console.log(`Data (UTC): ${now.toISOString()}`);
  console.log(`Mês UTC: ${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`);
  console.log(`Novos limites: ${NEW_MAX_PATIENTS} pacientes, ${NEW_MAX_EVOLUTIONS} evoluções/mês`);
  console.log("");
  console.log(`Usuários FREE ativos (excl. influenciador/dono/bloqueado): ${activeFreeUsers.length}`);
  console.log(`Acima de ${NEW_MAX_PATIENTS} pacientes: ${overPatients.length}`);
  console.log(`Acima de ${NEW_MAX_EVOLUTIONS} evoluções no mês: ${overEvolutions.length}`);
  console.log(`Acima de qualquer limite: ${overEither.length}`);
  console.log("");

  if (overPatients.length > 0) {
    console.log(`--- > ${NEW_MAX_PATIENTS} pacientes ---`);
    for (const r of overPatients.sort((a, b) => b.effectivePatients - a.effectivePatients)) {
      console.log(
        `  ${r.email ?? "(sem email)"} | ${r.name ?? "-"} | pacientes: ${r.effectivePatients} (campo: ${r.patientCountField}, real: ${r.actualPatients})`,
      );
    }
    console.log("");
  }

  if (overEvolutions.length > 0) {
    console.log(`--- > ${NEW_MAX_EVOLUTIONS} evoluções no mês (UTC) ---`);
    for (const r of overEvolutions.sort((a, b) => b.effectiveEvolutions - a.effectiveEvolutions)) {
      console.log(
        `  ${r.email ?? "(sem email)"} | ${r.name ?? "-"} | evoluções/mês: ${r.effectiveEvolutions} (contador: ${r.counterEvolutions}, real no mês: ${r.actualEvolutionsMonth})`,
      );
    }
    console.log("");
  }

  if (overEither.length === 0) {
    console.log("Nenhum usuário FREE ultrapassa os novos limites propostos.");
  }

  const distributionPatients = {
    "0": rows.filter((r) => r.effectivePatients === 0).length,
    "1-5": rows.filter((r) => r.effectivePatients >= 1 && r.effectivePatients <= 5).length,
    "6-10": rows.filter((r) => r.effectivePatients >= 6 && r.effectivePatients <= 10).length,
    "11-20": rows.filter((r) => r.effectivePatients >= 11 && r.effectivePatients <= 20).length,
    "21+": rows.filter((r) => r.effectivePatients > 20).length,
  };

  const distributionEvolutions = {
    "0": rows.filter((r) => r.effectiveEvolutions === 0).length,
    "1-10": rows.filter((r) => r.effectiveEvolutions >= 1 && r.effectiveEvolutions <= 10).length,
    "11-20": rows.filter((r) => r.effectiveEvolutions >= 11 && r.effectiveEvolutions <= 20).length,
    "21-40": rows.filter((r) => r.effectiveEvolutions >= 21 && r.effectiveEvolutions <= 40).length,
    "41+": rows.filter((r) => r.effectiveEvolutions > 40).length,
  };

  console.log("--- Distribuição pacientes (FREE) ---");
  console.log(distributionPatients);
  console.log("--- Distribuição evoluções/mês UTC (FREE) ---");
  console.log(distributionEvolutions);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
