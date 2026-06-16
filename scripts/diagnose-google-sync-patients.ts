/**
 * Diagnóstico: pacientes fantasma criados pela importação Google Agenda.
 * Uso: npx tsx scripts/diagnose-google-sync-patients.ts [email-do-profissional]
 */
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { PrismaClient } from "@prisma/client";
import { diagnoseGoogleSyncPatientsForUser } from "../src/lib/google-sync-patient-cleanup";

loadEnvFromProjectRoot();

async function main() {
  const emailFilter = process.argv[2]?.trim().toLowerCase();

  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL ausente.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.findMany({
      where: emailFilter ? { email: { equals: emailFilter, mode: "insensitive" } } : undefined,
      select: { id: true, email: true },
      orderBy: { email: "asc" },
    });

    if (users.length === 0) {
      console.log(emailFilter ? `Nenhum utilizador com email ${emailFilter}.` : "Nenhum utilizador.");
      return;
    }

    console.log("=== Diagnóstico — pacientes da importação Google Agenda ===\n");

    let totalGhosts = 0;
    for (const user of users) {
      const report = await diagnoseGoogleSyncPatientsForUser(user.id, user.email);
      totalGhosts += report.googleImportGhostPatients;

      console.log(`Utilizador: ${report.userEmail ?? report.userId}`);
      console.log(`  Pacientes totais:              ${report.totalPatients}`);
      console.log(`  Pacientes clínicos:            ${report.clinicalPatients}`);
      console.log(`  Placeholders agenda (agendaOnly): ${report.agendaPlaceholderPatients}`);
      console.log(`  Fantasmas Google (a limpar): ${report.googleImportGhostPatients}`);
      console.log(`  Marcações GOOGLE_SYNC:       ${report.googleSyncAppointments}`);

      if (report.ghostSamples.length > 0) {
        console.log("  Amostra de fantasmas:");
        for (const sample of report.ghostSamples) {
          console.log(
            `    - ${sample.name} (${sample.googleAppointmentCount} marcação(ões)) [${sample.id}]`,
          );
        }
        if (report.googleImportGhostPatients > report.ghostSamples.length) {
          console.log(
            `    … e mais ${report.googleImportGhostPatients - report.ghostSamples.length}`,
          );
        }
      }
      console.log("");
    }

    console.log(`Total de fantasmas Google em ${users.length} conta(s): ${totalGhosts}`);
    if (totalGhosts > 0) {
      console.log(
        "\nPara corrigir (dry-run): npx tsx scripts/cleanup-google-sync-patients.ts --dry-run",
      );
      console.log("Para aplicar:            npx tsx scripts/cleanup-google-sync-patients.ts");
    } else {
      console.log("\nNenhum fantasma Google detectado — listas clínicas devem estar limpas.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
