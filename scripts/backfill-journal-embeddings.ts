/**
 * Backfill: texto do relato → `HealthJournalEntry.embedding` (pgvector 512).
 *
 * Script CLI (manual/CI). A lógica é a mesma usada pela rota
 * `/api/cron/backfill-journal-embeddings` — compartilhada em
 * `src/lib/b2c/journal-embedding.ts`.
 *
 * Idempotente e retomável:
 *  - só pega registros com `embedding IS NULL` (por isso, reexecutar é barato
 *    e uma queda no meio do caminho não perde trabalho);
 *  - NÃO toca `body` nem `domains`;
 *  - lotes de 32 textos, que é o tamanho do `batchEmbedContents` do Gemini.
 *
 * Uso:
 *   npx tsx scripts/backfill-journal-embeddings.ts                    # dry-run
 *   npx tsx scripts/backfill-journal-embeddings.ts --apply            # grava
 *   npx tsx scripts/backfill-journal-embeddings.ts --apply --batch=64
 *   npx tsx scripts/backfill-journal-embeddings.ts --apply --limit=500
 *
 * Pré-requisito: migração `20261118200000_journal_entry_embedding` aplicada
 * (extensão `vector` habilitada no banco).
 */
import { prisma } from "../src/lib/prisma";
import { EMBEDDING_MODEL_ID, isEmbeddingAvailable } from "../src/lib/clinical-chat/embeddings";
import {
  embeddingTextForJournal,
  runJournalEmbeddingBackfill,
} from "../src/lib/b2c/journal-embedding";

export { embeddingTextForJournal };

async function main() {
  const apply = process.argv.includes("--apply");
  const batchArg = process.argv.find((arg) => arg.startsWith("--batch="));
  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const batchSize = batchArg ? Number(batchArg.split("=")[1]) : 32;
  const hardLimit = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

  if (!Number.isFinite(batchSize) || batchSize <= 0 || batchSize > 100) {
    throw new Error("--batch deve estar entre 1 e 100.");
  }
  if (!isEmbeddingAvailable()) {
    throw new Error("GEMINI_API_KEY ausente — sem chave não há embedding.");
  }

  console.log(
    `Backfill de embeddings (${EMBEDDING_MODEL_ID} · 512 dims) — ${
      apply ? "APLICANDO" : "DRY-RUN"
    } (lote ${batchSize})`,
  );

  const result = await runJournalEmbeddingBackfill({
    batchSize,
    maxRows: hardLimit,
    apply,
  });

  console.log("Resultado:", result);
  if (!apply) {
    console.log("Nada foi gravado. Rode com --apply para aplicar.");
  }
}

main()
  .catch((error) => {
    console.error("Falha no backfill de embeddings:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
