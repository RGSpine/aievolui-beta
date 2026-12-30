/**
 * Backfill histórico de `PatientExam.storage_path` a partir de `file_url`.
 *
 * A coluna legada `file_url` foi removida na migration
 * `20261222002000_patient_exam_drop_file_url` e o `storage_path` é agora
 * `NOT NULL` (migration `20261222000000_patient_exam_storage_path` +
 * `20261222002000_patient_exam_drop_file_url`). Em bases atuais não há linhas
 * a corrigir — este script permanece apenas para informar o estado.
 *
 * Uso: `npm run backfill:patient-exam-storage` (DRY_RUN=1 idem).
 */
import dotenv from "dotenv";
import { resolvePrismaDatabaseUrl } from "../src/lib/prisma-db-url";

dotenv.config();
if (process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = resolvePrismaDatabaseUrl(process.env.DATABASE_URL);
}

async function main() {
  const { prisma } = await import("../src/lib/prisma");

  // `storagePath` é NOT NULL no schema atual; a contagem é sempre 0 em bases
  // migradas. Mantido para reportar bases dessincronizadas (schema antigo).
  const missing = await prisma.patientExam.count({
    where: { storagePath: { equals: "" } },
  });

  console.log(
    `[backfill:patient-exam-storage] storage_path vazio/encurtado: ${missing}.` +
      (missing > 0
        ? " Rode o backfill original a partir do histórico do git (file_url legado)."
        : " Nada a fazer (coluna legada file_url já removida)."),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/lib/prisma");
    await prisma.$disconnect();
  });
