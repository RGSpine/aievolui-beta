/**
 * Remove pacientes fantasma da importação Google e reassocia marcações ao placeholder.
 * Uso:
 *   npx tsx scripts/cleanup-google-sync-patients.ts --dry-run
 *   npx tsx scripts/cleanup-google-sync-patients.ts
 *   npx tsx scripts/cleanup-google-sync-patients.ts --email=robertoguanaes@gmail.com
 */
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { PrismaClient } from "@prisma/client";
import { cleanupGoogleImportGhostPatients } from "../src/lib/google-sync-patient-cleanup";

loadEnvFromProjectRoot();

function parseArgs() {
  const dryRun = process.argv.includes("--dry-run");
  const emailArg = process.argv.find((a) => a.startsWith("--email="));
  const email = emailArg?.slice("--email=".length).trim().toLowerCase();
  return { dryRun, email };
}

async function main() {
  const { dryRun, email } = parseArgs();

  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL ausente.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    let userId: string | undefined;
    if (email) {
      const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true, email: true },
      });
      if (!user) {
        console.error(`Utilizador não encontrado: ${email}`);
        process.exit(1);
      }
      userId = user.id;
      console.log(`Conta alvo: ${user.email}`);
    }

    console.log(dryRun ? "=== Dry-run — nenhuma alteração será gravada ===\n" : "=== Aplicando limpeza ===\n");

    const result = await cleanupGoogleImportGhostPatients({ userId, dryRun });

    console.log(`Contas processadas:        ${result.usersProcessed}`);
    console.log(`Placeholders garantidos:   ${result.placeholdersEnsured}`);
    console.log(`Marcações reassociadas:    ${result.appointmentsReassigned}`);
    console.log(`Pacientes removidos:       ${result.patientsDeleted}`);

    if (dryRun && result.patientsDeleted > 0) {
      console.log("\nExecute sem --dry-run para aplicar.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
