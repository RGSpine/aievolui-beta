-- Embedding semântico dos relatos do paciente (sinal 3 do RAG do histórico).
--
-- ADITIVA E NÃO DESTRUTIVA: coluna nullable, nada é reescrito, nada é apagado.
-- Registros antigos ficam com `embedding IS NULL` até o backfill rodar
-- (`scripts/backfill-journal-embeddings.ts`, idempotente e retomável).
--
-- DIMENSÃO 512: `gemini-embedding-001` truncado via Matryoshka (2 KB por vetor
-- em vez de 12 KB no formato nativo de 3072). O app normaliza L2 ao gerar
-- (`src/lib/clinical-chat/embeddings.ts`) — sem isso o cosseno fica distorcido,
-- porque o Gemini não renormaliza ao truncar.
--
-- PRÉ-REQUISITO: a extensão `vector` precisa estar habilitada no banco. Em
-- Supabase: Dashboard → Database → Extensions → `vector`. Se o plano/servidor
-- não permitir, esta migração falha com "type vector does not exist" — nesse
-- caso o app continua funcionando com structured + lexical (o retrieval degrada
-- sozinho; nada quebra).

CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE "HealthJournalEntry" ADD COLUMN "embedding" vector(512);

-- Índice HNSW (cosseno) para busca aproximada por similaridade.
--
-- `m = 16` / `ef_construction = 64` são o padrão razoável para ≤ 1M linhas com
-- dimensão 512. `CONCURRENTLY` NÃO é usado: a tabela é criada dentro da
-- transação da migração do Prisma, e as linhas já existentes estão com
-- `embedding IS NULL`, então o índice nasce praticamente vazio.
CREATE INDEX "HealthJournalEntry_embedding_hnsw_idx"
  ON "HealthJournalEntry"
  USING hnsw ("embedding" vector_cosine_ops);
