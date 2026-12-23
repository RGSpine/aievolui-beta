-- Severidade clínica no compartilhamento profissional (fila de risco).
--
-- POR QUE UMA COLUNA E NÃO SÓ O TÍTULO
-- O alerta do Red Flag Detector entrava em `SharedHealthUpdate` como um
-- compartilhamento comum: mesmo título genérico, mesma prioridade. O
-- profissional só descobria a piora abrindo o item. Com a severidade em coluna:
--
-- 1. a caixa ordena por risco de forma determinística (não por string);
-- 2. o filtro "só alertas" vira índice, não `LIKE` no `title`;
-- 3. o `title` pode ser reescrito no futuro sem quebrar a ordenação.
--
-- ADITIVA E NÃO DESTRUTIVA: coluna nullable. Linhas existentes ficam com
-- `triage_severity IS NULL` — que é exatamente o significado correto
-- ("compartilhamento comum, não alerta"). Nada é reescrito.

ALTER TABLE "SharedHealthUpdate"
  ADD COLUMN "triage_severity" VARCHAR(10);

-- Índice parcial: só as linhas de alerta são indexadas. Compartilhamentos comuns
-- são a maioria e não precisam entrar na fila de risco.
CREATE INDEX "SharedHealthUpdate_professional_user_triage_idx"
  ON "SharedHealthUpdate" ("professional_user_id", "triage_severity", "created_at")
  WHERE "triage_severity" IS NOT NULL;
