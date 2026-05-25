/**
 * Atualiza checksums em _prisma_migrations apos editar migration.sql ja aplicadas.
 * Uso: npx tsx scripts/sync-migration-checksums.ts [nome_da_migracao ...]
 * Sem argumentos: sincroniza todas as pastas em prisma/migrations.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const MIGRATIONS_DIR = path.join(process.cwd(), "prisma", "migrations");

function checksumOf(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

async function listMigrationDirs(filter?: string[]): Promise<string[]> {
  const entries = await readdir(MIGRATIONS_DIR, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort();
  if (filter?.length) {
    return dirs.filter((d) => filter.includes(d));
  }
  return dirs;
}

async function main() {
  const filter = process.argv.slice(2);
  const dirs = await listMigrationDirs(filter.length ? filter : undefined);
  const prisma = new PrismaClient();

  try {
    for (const dir of dirs) {
      const sqlPath = path.join(MIGRATIONS_DIR, dir, "migration.sql");
      const content = await readFile(sqlPath, "utf8");
      const checksum = checksumOf(content);

      const updated = await prisma.$executeRaw`
        UPDATE "_prisma_migrations"
        SET "checksum" = ${checksum}
        WHERE "migration_name" = ${dir}
      `;

      console.log(`${dir}: checksum atualizado (rows=${updated})`);
    }

    const failed = await prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name
      FROM "_prisma_migrations"
      WHERE finished_at IS NULL
      ORDER BY migration_name
    `;

    if (failed.length > 0) {
      console.warn("\nMigracoes ainda sem finished_at:");
      console.warn(failed.map((r) => r.migration_name));
      console.warn("Execute: npx tsx scripts/repair-prisma-migration-history.ts");
    } else {
      console.log("\nHistorico _prisma_migrations consistente.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
