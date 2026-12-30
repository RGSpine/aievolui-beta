-- Remove a coluna legada `PatientExam."fileUrl"` e torna `storage_path` a única
-- fonte de verdade do caminho do objeto (bucket privado `patient-exams`).
--
-- PRÉ-REQUISITOS (executar antes em produção — ver SECURITY.md §10):
--   1) `npm run backfill:patient-exam-storage` (popula `storage_path` a partir
--      da URL pública legada; idempotente, aceite `DRY_RUN=1`).
--   2) `docs/supabase/patient-exams-legacy-url-cleanup.sql` (reescreve URLs
--      públicas remanescentes em "fileUrl" para `exam-storage://...`).
--   3) Confirmar que não restam linhas com `storage_path` nulo/vazio.
--
-- NOTA: no banco a coluna legada é `"fileUrl"` (camelCase — o schema Prisma
-- nunca teve `@map("file_url")` para este campo). `UserDocumentTemplate`,
-- ao contrário, usa `file_url` (snake_case).
--
-- Caso existam linhas pendentes, esta migração faz um último backfill
-- best-effort a partir do sufixo `.../object/public/patient-exams/<path>`
-- antes de tornar a coluna NOT NULL — garantindo que nenhum registro fique
-- sem caminho. A seção é idempotente.

-- 1) Backfill best-effort residual a partir de URLs públicas legadas.
UPDATE "PatientExam"
SET "storage_path" = substring("fileUrl" from '/object/public/patient-exams/([^?#]+)$')
WHERE ("storage_path" IS NULL OR "storage_path" = '')
  AND "fileUrl" LIKE '%/object/public/patient-exams/%'
  AND substring("fileUrl" from '/object/public/patient-exams/([^?#]+)$') IS NOT NULL;

-- 2) Backfill residual a partir do esquema interno `exam-storage://<path>`.
UPDATE "PatientExam"
SET "storage_path" = substring("fileUrl" from '^exam-storage://(.+)$')
WHERE ("storage_path" IS NULL OR "storage_path" = '')
  AND "fileUrl" LIKE 'exam-storage://%'
  AND substring("fileUrl" from '^exam-storage://(.+)$') <> '';

-- 3) Aborta se ainda houver registros sem storage_path (não dropar a coluna
--    legada com dados possivelmente irrecuperáveis).
DO $$
DECLARE
  missing_count INTEGER;
BEGIN
  SELECT count(*) INTO missing_count
  FROM "PatientExam"
  WHERE "storage_path" IS NULL OR "storage_path" = '';
  IF missing_count > 0 THEN
    RAISE EXCEPTION 'PatientExam: % registro(s) sem storage_path; rode o backfill antes de dropar fileUrl', missing_count;
  END IF;
END $$;

-- 4) Torna `storage_path` obrigatório.
ALTER TABLE "PatientExam" ALTER COLUMN "storage_path" SET NOT NULL;

-- 5) Remove a coluna legada de URL pública.
ALTER TABLE "PatientExam" DROP COLUMN IF EXISTS "fileUrl";
