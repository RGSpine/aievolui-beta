/**
 * Backfill: marcador legado no `body` → coluna `HealthJournalEntry.domains`.
 *
 * Idempotente e não destrutivo:
 *  - só preenche registros com `domains IS NULL`;
 *  - NÃO altera o `body` (a linha «⚠ medidas declaradas» continua lá; a coluna
 *    manda na leitura, o texto é só fallback para registros não cobertos);
 *  - reexecutar não muda nada nos registros já preenchidos.
 *
 * Uso:
 *   npx tsx scripts/backfill-journal-domains.ts            # dry-run
 *   npx tsx scripts/backfill-journal-domains.ts --apply    # grava
 *   npx tsx scripts/backfill-journal-domains.ts --apply --batch=500
 */
import { prisma } from "../src/lib/prisma";
import { backfillJournalDomains } from "../src/lib/b2c/journal-structured";

async function main() {
  const apply = process.argv.includes("--apply");
  const batchArg = process.argv.find((arg) => arg.startsWith("--batch="));
  const batchSize = batchArg ? Number(batchArg.split("=")[1]) : 200;

  if (!Number.isFinite(batchSize) || batchSize <= 0) {
    throw new Error("--batch deve ser um número positivo.");
  }

  console.log(
    `Backfill de domínios do relato — ${apply ? "APLICANDO" : "DRY-RUN"} (lote ${batchSize})`,
  );

  const result = await backfillJournalDomains(
    {
      async findBatch(cursor) {
        return prisma.healthJournalEntry.findMany({
          where: cursor ? { id: { gt: cursor } } : undefined,
          orderBy: { id: "asc" },
          take: batchSize,
          select: { id: true, body: true, domains: true },
        });
      },
      async updateOne(id, domains) {
        if (!apply) return;
        await prisma.healthJournalEntry.update({
          where: { id },
          data: { domains },
        });
      },
    },
    { batchSize },
  );

  console.log("Resultado:", result);
  if (!apply && result.filled > 0) {
    console.log("Nada foi gravado. Rode com --apply para aplicar.");
  }
}

main()
  .catch((error) => {
    console.error("Falha no backfill:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
