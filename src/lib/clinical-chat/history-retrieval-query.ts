/**
 * Consulta ao banco para o retrieval do histórico longo.
 *
 * Separado do ranqueamento (`history-retrieval.ts`, puro) porque aqui há Prisma e
 * aqui se decide QUANTO ler. Regra: puxar um conjunto limitado (`scanLimit`) de
 * candidatos por relevância estrutural e por recência, nunca a tabela inteira.
 *
 * Estratégia de leitura em duas ondas:
 *  1. Relatos com o domínio pedido (filtro JSON no Postgres) — usa o índice de
 *     expressão da migração `20261118190000`.
 *  2. Relatos recentes na janela de datas (para o sinal lexical).
 * As duas listas são unidas por id, então um relato com domínio E termo não
 * duplica.
 */
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  detectQueryDomains,
  formatRetrievalBlock,
  journalRowToCandidate,
  scoreCandidates,
  summaryRowToCandidate,
  type RetrievalCandidate,
  type ScoredCandidate,
} from "@/lib/clinical-chat/history-retrieval";
import type { JournalDomain } from "@/lib/b2c/journal-domains";
import { Prisma } from "@prisma/client";
import {
  EMBEDDING_DIMENSIONS,
  embedQuery,
  isEmbeddingAvailable,
  toPgVectorLiteral,
} from "@/lib/clinical-chat/embeddings";

export type RetrieveHistoryInput = {
  healthProfileId: string;
  question: string;
  /** Janela: padrão 12 meses atrás. */
  sinceMonths?: number;
  /** Domínios explícitos; se omitido, são detectados na pergunta. */
  domains?: JournalDomain[];
  /** Teto de registros lidos do banco por onda. */
  scanLimit?: number;
  /** Quantos candidatos entram no bloco final. */
  topK?: number;
  maxChars?: number;
};

export type RetrieveHistoryResult = {
  block: string | null;
  candidates: ScoredCandidate[];
  scanned: { journals: number; consultations: number };
  domains: JournalDomain[];
};

function monthsAgo(months: number): Date {
  const date = new Date();
  date.setMonth(date.getMonth() - months);
  return date;
}

/**
 * Onda vetorial: relatos com `embedding` mais próximos da pergunta.
 *
 * SQL cru porque o Prisma Client não tipa `vector` (só `Unsupported`, que é
 * justamente "não leia/escreva por mim"). O operador `<=>` do pgvector é
 * distância de cosseno: `1 - distância` = similaridade.
 *
 * A coluna é interpolada a partir de `EMBEDDING_DIMENSIONS` (número da nossa
 * constante, nunca entrada do usuário) — não há superfície de injeção. O vetor
 * da pergunta e o `healthProfileId` vão como parâmetros.
 */
async function fetchVectorCandidates(params: {
  healthProfileId: string;
  queryEmbedding: number[];
  limit: number;
  since: Date;
}): Promise<RetrievalCandidate[]> {
  const distance = `"embedding" <=> $2::vector(${EMBEDDING_DIMENSIONS})`;
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      body: string;
      domains: unknown;
      createdAt: Date;
      embedding: string;
    }>
  >(
    `SELECT "id", "body", "domains", "created_at" AS "createdAt",
            "embedding"::text AS "embedding"
       FROM "HealthJournalEntry"
      WHERE "health_profile_id" = $1
        AND "embedding" IS NOT NULL
        AND "created_at" >= $4
      ORDER BY ${distance}
      LIMIT $3`,
    params.healthProfileId,
    toPgVectorLiteral(params.queryEmbedding),
    params.limit,
    params.since,
  );

  return rows.map((row) =>
    journalRowToCandidate({
      id: row.id,
      body: row.body,
      domains: row.domains,
      createdAt: row.createdAt,
      // pgvector sai como `[0.1,0.2,…]` em texto; o parse é o mesmo do backfill.
      embedding: parsePgVector(row.embedding),
    }),
  );
}

/** `[0.12,-0.03,…]` → `number[]`. Tolera nulo e lixo sem lançar. */
export function parsePgVector(raw: unknown): number[] | null {
  if (typeof raw !== "string") return null;
  const inner = raw.trim().replace(/^\[|\]$/g, "");
  if (!inner) return null;
  const values = inner.split(",").map((part) => Number(part.trim()));
  if (values.length === 0 || values.some((n) => !Number.isFinite(n))) return null;
  return values;
}

export async function retrievePatientHistory(
  input: RetrieveHistoryInput,
): Promise<RetrieveHistoryResult> {
  const domains =
    input.domains && input.domains.length > 0
      ? input.domains
      : detectQueryDomains(input.question);
  const since = monthsAgo(input.sinceMonths ?? 12);
  const scanLimit = Math.min(Math.max(input.scanLimit ?? 120, 20), 400);
  const topK = Math.min(Math.max(input.topK ?? 8, 1), 20);
  const maxChars = Math.min(Math.max(input.maxChars ?? 3_500, 500), 8_000);

  let journals: Array<RetrievalCandidate> = [];
  let consultations: Array<RetrievalCandidate> = [];
  let vectorCandidates: Array<RetrievalCandidate> = [];
  let queryEmbedding: number[] | null = null;

  try {
    const [withDomain, recent] = await Promise.all([
      domains.length > 0
        ? prisma.healthJournalEntry.findMany({
            where: {
              healthProfileId: input.healthProfileId,
              createdAt: { gte: since },
              // `domains.domains.<domain>` existe — bate no índice de expressão
              // criado em `20261118190000_journal_entry_domains`. Cada domínio vira
              // um ramo do OR; sem domínio, a onda 2 (recência) cobre o lexical.
              OR: domains.map((domain) => ({
                domains: {
                  path: ["domains", domain],
                  not: Prisma.AnyNull,
                },
              })),
            },
            orderBy: { createdAt: "desc" },
            take: scanLimit,
            select: { id: true, body: true, domains: true, createdAt: true },
          })
        : Promise.resolve([]),
      prisma.healthJournalEntry.findMany({
        where: {
          healthProfileId: input.healthProfileId,
          createdAt: { gte: since },
        },
        orderBy: { createdAt: "desc" },
        take: scanLimit,
        select: { id: true, body: true, domains: true, createdAt: true },
      }),
    ]);

    const merged = new Map<string, (typeof recent)[number]>();
    for (const row of [...withDomain, ...recent]) merged.set(row.id, row);
    journals = [...merged.values()].map(journalRowToCandidate);

    const summaries = await prisma.clinicalSummary.findMany({
      where: {
        healthProfileId: input.healthProfileId,
        createdAt: { gte: since },
      },
      orderBy: { createdAt: "desc" },
      take: Math.ceil(scanLimit / 4),
      select: {
        id: true,
        translatedExplanation: true,
        originalText: true,
        createdAt: true,
        structured: true,
      },
    });
    consultations = summaries.map(summaryRowToCandidate);
  } catch (error) {
    // Busca é complemento: falhar aqui não pode derrubar o contexto clínico.
    logger.warn("Retrieval do histórico falhou — segue sem o bloco", {
      feature: "clinical-chat-retrieval",
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      block: null,
      candidates: [],
      scanned: { journals: 0, consultations: 0 },
      domains,
    };
  }

  // ── Onda 3: semântica (opcional) ────────────────────────────────────────────
  // Só roda quando há chave Gemini. A falha aqui (extensão `vector` ausente,
  // coluna ainda não vetorizada, 429) cai no `catch` e o pool continua com
  // structured + lexical — nada quebra.
  if (isEmbeddingAvailable()) {
    try {
      queryEmbedding = await embedQuery(input.question);
      if (queryEmbedding) {
        vectorCandidates = await fetchVectorCandidates({
          healthProfileId: input.healthProfileId,
          // Mesma janela de datas das ondas estruturada/lexical: a busca
          // semântica não pode trazer entradas fora do período pedido.
          since,
          queryEmbedding,
          limit: Math.max(Math.ceil(scanLimit / 4), 10),
        });
      }
    } catch (error) {
      queryEmbedding = null;
      logger.warn("Onda vetorial indisponível — segue com structured + lexical", {
        feature: "clinical-chat-retrieval",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Pool único por `id`: um relato que veio em mais de uma onda entra UMA vez,
  // sob a versão que carrega embedding + domínios.
  const pool = new Map<string, RetrievalCandidate>();
  for (const candidate of [...journals, ...consultations, ...vectorCandidates]) {
    const existing = pool.get(candidate.id);
    if (!existing) {
      pool.set(candidate.id, candidate);
      continue;
    }
    pool.set(candidate.id, {
      ...existing,
      embedding: existing.embedding ?? candidate.embedding ?? null,
      domains: existing.domains ?? candidate.domains,
      declared: existing.declared ?? candidate.declared,
      text: existing.text.length >= candidate.text.length ? existing.text : candidate.text,
    });
  }

  const scored = scoreCandidates({
    candidates: [...pool.values()],
    query: { question: input.question, domains, since },
    queryEmbedding,
    threshold: 0.3,
  }).slice(0, topK);

  if (scored.length === 0) {
    return {
      block: null,
      candidates: [],
      scanned: { journals: journals.length, consultations: consultations.length },
      domains,
    };
  }

  const block = formatRetrievalBlock({
    candidates: scored,
    query: { question: input.question, domains, since },
    maxChars,
  });
  if (!block) {
    return {
      block: null,
      candidates: [],
      scanned: { journals: journals.length, consultations: consultations.length },
      domains,
    };
  }

  logger.info("Retrieval do histórico longo", {
    feature: "clinical-chat-retrieval",
    domains,
    journals: journals.length,
    consultations: consultations.length,
    selected: scored.length,
    blockChars: block.length,
  });

  return {
    block,
    candidates: scored,
    scanned: { journals: journals.length, consultations: consultations.length },
    domains,
  };
}
