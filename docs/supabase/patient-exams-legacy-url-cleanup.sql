-- =====================================================================
-- Cura de URLs públicas legadas do bucket `patient-exams`
-- =====================================================================
-- Execute APÓS:
--   1) prisma migrate deploy (coluna storage_path)
--   2) npm run backfill:patient-exam-storage (preenche storage_path)
--   3) docs/supabase/patient-exams-private.sql (bucket privado)
--
-- Objetivo: eliminar das tabelas qualquer referência a URLs públicas do
-- Storage (`.../storage/v1/object/public/patient-exams/...`) para que, mesmo
-- que um link antigo exista num histórico de chat/WhatsApp, não haja registro
-- no banco apontando para um objeto público.
--
-- O campo `PatientExam."fileUrl"` passa a conter o esquema interno
-- `exam-storage://<path>` (nunca resolve fora do servidor). A leitura real é
-- mediada por `/api/patient-exams/[examId]/file` → signed URL de 60 s.
--
-- ATENÇÃO ao nome das colunas:
--   * "PatientExam"."fileUrl"            (camelCase — sem @map no schema Prisma)
--   * "UserDocumentTemplate"."file_url"  (snake_case — com @map("file_url"))

BEGIN;

-- 1) PatientExam: só limpa registros cujo storage_path já foi preenchido.
UPDATE "PatientExam"
SET "fileUrl" = 'exam-storage://' || "storage_path"
WHERE "storage_path" IS NOT NULL
  AND "storage_path" <> ''
  AND "fileUrl" LIKE '%/storage/v1/object/public/patient-exams/%';

-- 2) UserDocumentTemplate: modelos de documentos do profissional no mesmo bucket.
UPDATE "UserDocumentTemplate"
SET "file_url" = 'exam-storage://' ||
    substring("file_url" from '/storage/v1/object/public/patient-exams/(.+)$')
WHERE "file_url" LIKE '%/storage/v1/object/public/patient-exams/%';

COMMIT;

-- Verificação (esperado: 0 em ambas):
-- SELECT count(*) FROM "PatientExam"
--   WHERE "fileUrl" LIKE '%/storage/v1/object/public/%';
-- SELECT count(*) FROM "UserDocumentTemplate"
--   WHERE "file_url" LIKE '%/storage/v1/object/public/%';

-- Inventário de pendentes de backfill (esperado: 0):
-- SELECT count(*) FROM "PatientExam"
--   WHERE "storage_path" IS NULL AND "fileUrl" LIKE '%/storage/v1/object/public/patient-exams/%';
