-- Triagem clínica determinística do relato (red flag + comparativo com o top tier).
--
-- ADITIVA E NÃO DESTRUTIVA: coluna nullable, nada é reescrito.
--
-- POR QUE PERSISTIR E NÃO SÓ CALCULAR NA HORA
-- 1. A avaliação depende do estado do prontuário NAQUELE momento. "A dor piorou"
--    só é divergência se a evolução de então esperava melhora — recalcular meses
--    depois, contra um prontuário novo, mudaria a leitura de um relato passado.
-- 2. O alerta ao profissional precisa de trilha auditável (LGPD art. 37): quem
--    disparou, quando, contra qual fonte.
-- 3. A conversa da Ester pode usar a triagem sem rodar o comparativo de novo.
--
-- Registros anteriores ficam com `triage IS NULL`; leitura trata null como
-- "sem triagem", nunca como "sem risco" (`parseJournalTriage`).
--
-- FORMATO: `journalTriageSchema` (versão 1) em
-- `src/lib/clinical-chat/assess-journal-entry.ts`. Mudança de forma exige
-- nova versão + leitor compatível — não alterar a v1.
--
-- ÍNDICE PARCIAL: a consulta quente é "relatos com alarme deste perfil, mais
-- recentes primeiro" (fila de alerta do profissional). O índice cobre só as
-- linhas com triagem, então não cresce com relatos tranquilos.

ALTER TABLE "HealthJournalEntry"
  ADD COLUMN "triage" JSONB;

CREATE INDEX "HealthJournalEntry_triage_idx"
  ON "HealthJournalEntry" ("health_profile_id", "created_at" DESC)
  WHERE "triage" IS NOT NULL;
