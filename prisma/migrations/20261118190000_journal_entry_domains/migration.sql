-- Coluna estruturada de domínios do relato (água, urina, fezes, sono, dor, humor).
--
-- ADITIVA E NÃO DESTRUTIVA: a coluna é nullable e o `body` NÃO é reescrito aqui.
-- Relatos anteriores continuam legíveis pelo parser do marcador
-- `⚠ medidas declaradas:` (src/lib/b2c/journal-structured.ts), que só é usado
-- como fallback quando `domains IS NULL`.
--
-- O backfill é feito por script idempotente (`scripts/backfill-journal-domains.ts`),
-- não nesta migração: em tabela grande, um UPDATE em massa aqui travaria o
-- deploy e não há como rodar em transação curta com segurança.

ALTER TABLE "HealthJournalEntry" ADD COLUMN "domains" JSONB;

-- Índice de expressão para consultas por domínio (RAG do item 2):
-- "relatos em que houve declaração de hidratação" sem varrer a tabela inteira.
CREATE INDEX "HealthJournalEntry_domains_hydration_idx"
  ON "HealthJournalEntry" (("domains" -> 'domains' -> 'hydration'))
  WHERE "domains" -> 'domains' -> 'hydration' IS NOT NULL;
