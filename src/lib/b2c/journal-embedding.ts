/**
 * Embedding de relato do diário (`HealthJournalEntry.embedding`, pgvector 512).
 *
 * Usado em dois caminhos:
 *  - escrita (on-demand): `embedJournalEntryBestEffort` é chamado depois de
 *    criar/editar um relato — nunca bloqueia nem lança;
 *  - backfill em lote: `runJournalEmbeddingBackfill` (cron/rota administrativa)
 *    para os registros antigos e para repetir falhas recentes.
 *
 * O texto embedado é a MESMA composição usada no bloco do retrieval
 * (`embeddingTextForJournal`), para vetor e texto nunca divergirem.
 */
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  embedDocuments,
  isEmbeddingAvailable,
  toPgVectorLiteral,
} from "@/lib/clinical-chat/embeddings";
import {
  formatDeclaredMeasures,
  resolveJournalDomains,
} from "@/lib/b2c/journal-structured";

const MARKER = "⚠ medidas declaradas:";

/** Mesma composição usada no bloco do prompt — vetor e texto não divergem. */
export function embeddingTextForJournal(row: {
  body: string;
  domains?: unknown;
}): string {
  const index = row.body.indexOf(MARKER);
  const free = index >= 0 ? row.body.slice(0, index).trim() : row.body.trim();
  const declared = formatDeclaredMeasures(resolveJournalDomains(row));
  return declared ? `${free}\nMedidas: ${declared}` : free;
}

/** Grava o vetor de uma entrada já persistida (idempotente). */
export async function persistJournalEmbedding(
  entryId: string,
  vector: number[],
): Promise<void> {
  await prisma.$executeRawUnsafe(
    `UPDATE "HealthJournalEntry" SET "embedding" = $2::vector WHERE "id" = $1`,
    entryId,
    toPgVectorLiteral(vector),
  );
}

/**
 * Embeda uma entrada do diário e grava o vetor. Retorna `true` quando gravou.
 * Silencioso por design: chamado dentro de `after(...)` ou fire-and-forget.
 */
export async function embedJournalEntryAndPersist(
  entryId: string,
): Promise<boolean> {
  if (!isEmbeddingAvailable()) return false;
  try {
    const row = await prisma.healthJournalEntry.findUnique({
      where: { id: entryId },
      select: { id: true, body: true, domains: true },
    });
    if (!row) return false;
    const [vector] = await embedDocuments([embeddingTextForJournal(row)]);
    if (!vector) {
      logger.warn("journal embedding: provedor não retornou vetor", {
        feature: "b2c-journal-embedding",
        entryId,
      });
      return false;
    }
    await persistJournalEmbedding(entryId, vector);
    return true;
  } catch (error) {
    logger.warn("journal embedding falhou (relato preservado)", {
      feature: "b2c-journal-embedding",
      entryId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Agenda o embedding para depois da resposta (Next `after`). Fallback
 * fire-and-forget quando `after` não está disponível no runtime.
 */
export function scheduleJournalEmbedding(entryId: string): void {
  const run = () => {
    void embedJournalEntryAndPersist(entryId).catch(() => undefined);
  };
  try {
    after(run);
  } catch {
    run();
  }
}

export type JournalEmbeddingBackfillResult = {
  processed: number;
  written: number;
  failed: number;
};

/**
 * Backfill em lote de registros com `embedding IS NULL`.
 * `apply=false` executa em dry-run (lê e conta, sem gravar).
 */
export async function runJournalEmbeddingBackfill(
  options: { batchSize?: number; maxRows?: number; apply?: boolean } = {},
): Promise<JournalEmbeddingBackfillResult> {
  const batchSize = Math.min(Math.max(options.batchSize ?? 32, 1), 100);
  const maxRows = options.maxRows ?? Number.POSITIVE_INFINITY;
  const apply = options.apply ?? true;

  let processed = 0;
  let written = 0;
  let failed = 0;
  let cursor: string | null = null;

  if (!isEmbeddingAvailable()) {
    logger.warn("journal embedding backfill: GEMINI_API_KEY ausente", {
      feature: "b2c-journal-embedding",
    });
    return { processed, written, failed };
  }

  for (;;) {
    const rows: Array<{ id: string; body: string; domains: unknown }> =
      await prisma.healthJournalEntry.findMany({
        where: cursor ? { id: { gt: cursor } } : undefined,
        orderBy: { id: "asc" },
        take: batchSize,
        select: { id: true, body: true, domains: true },
      });
    if (rows.length === 0) break;

    const pending = await filterWithoutEmbedding(rows);
    if (pending.length > 0) {
      const embeddings = await embedDocuments(pending.map(embeddingTextForJournal));
      for (let index = 0; index < pending.length; index += 1) {
        const vector = embeddings[index];
        const id = pending[index]!.id;
        if (!vector) {
          failed += 1;
          continue;
        }
        if (apply) {
          await persistJournalEmbedding(id, vector);
        }
        written += 1;
      }
    }

    processed += rows.length;
    cursor = rows[rows.length - 1]!.id;
    if (processed >= maxRows) break;
  }

  return { processed, written, failed };
}

async function filterWithoutEmbedding<
  T extends { id: string; body: string; domains: unknown },
>(rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  const ids = rows.map((row) => row.id);
  const existing = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT "id" FROM "HealthJournalEntry" WHERE "id" = ANY($1::text[]) AND "embedding" IS NOT NULL`,
    ids,
  );
  const done = new Set(existing.map((row) => row.id));
  return rows.filter((row) => !done.has(row.id));
}
