/**
 * Remove tentativas falhas duplicadas em _prisma_migrations (finished_at IS NULL)
 * quando já existe um registro concluído para o mesmo migration_name.
 *
 * Uso: npx tsx scripts/repair-prisma-migration-history.ts
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const prisma = new PrismaClient();

  try {
    const before = await prisma.$queryRaw<
      { migration_name: string; cnt: bigint }[]
    >`
      SELECT migration_name, COUNT(*)::bigint AS cnt
      FROM "_prisma_migrations"
      GROUP BY migration_name
      HAVING COUNT(*) > 1
      ORDER BY migration_name
    `;

    if (before.length > 0) {
      console.log("Migrações com mais de um registro (antes):");
      for (const row of before) {
        console.log(`  ${row.migration_name}: ${row.cnt}`);
      }
    }

    const deleted = await prisma.$executeRaw`
      DELETE FROM "_prisma_migrations" AS doomed
      WHERE doomed.finished_at IS NULL
        AND EXISTS (
          SELECT 1 FROM "_prisma_migrations" AS ok
          WHERE ok.migration_name = doomed.migration_name
            AND ok.finished_at IS NOT NULL
            AND ok.id <> doomed.id
        )
    `;

    console.log(`Registros falhos órfãos removidos: ${deleted}`);

    const stillFailed = await prisma.$queryRaw<
      { migration_name: string; started_at: Date }[]
    >`
      SELECT migration_name, started_at
      FROM "_prisma_migrations"
      WHERE finished_at IS NULL
      ORDER BY migration_name, started_at
    `;

    if (stillFailed.length > 0) {
      console.warn("\nAinda sem finished_at (migração realmente pendente/falha):");
      for (const row of stillFailed) {
        console.warn(`  ${row.migration_name} @ ${row.started_at.toISOString()}`);
      }
      console.warn(
        "\nSe o schema já estiver correto: npx prisma migrate resolve --applied <nome>",
      );
    } else {
      console.log("\nHistórico limpo: nenhuma migração com finished_at NULL.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
