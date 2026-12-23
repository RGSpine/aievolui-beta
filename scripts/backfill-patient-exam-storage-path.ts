/**
 * Backfill de `PatientExam.storagePath` a partir da URL pública legada.
 *
 * Idempotente e retomável: só toca em linhas com `storage_path IS NULL`.
 * Rode com `npm run backfill:patient-exam-storage` (adicionar ao package.json)
 * ou `npx tsx scripts/backfill-patient-exam-storage-path.ts`.
 *
 * `--dry-run` mostra o que mudaria sem escrever.
 */
import { prisma } from "../src/lib/prisma";
import { storagePathFromLegacyPublicUrl } from "../src/lib/patient-exam-storage";

const DRY_RUN = process.argv.includes("--dry-run");
const BATCH = 200;

async function main() {
  let cursor: string | undefined;
  let updated = 0;
  let skipped = 0;

  for (;;) {
    const rows = await prisma.patientExam.findMany({
      where: { storagePath: null },
      select: { id: true, fileUrl: true },
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    if (rows.length === 0) break;
    cursor = rows[rows.length - 1]!.id;

    for (const row of rows) {
      const objectPath = storagePathFromLegacyPublicUrl(row.fileUrl);
      if (!objectPath) {
        skipped += 1;
        console.warn(`[skip] ${row.id}: URL fora do bucket de exames`);
        continue;
      }
      if (DRY_RUN) {
        console.log(`[dry-run] ${row.id} -> ${objectPath}`);
        updated += 1;
        continue;
      }
      await prisma.patientExam.update({
        where: { id: row.id },
        data: { storagePath: objectPath },
      });
      updated += 1;
    }
  }

  console.log(
    `${DRY_RUN ? "[dry-run] " : ""}storage_path preenchido: ${updated} · ignorados: ${skipped}`,
  );

  const remaining = await prisma.patientExam.count({ where: { storagePath: null } });
  if (remaining > 0) {
    console.log(`Ainda sem storage_path: ${remaining} (revise os avisos acima)`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
