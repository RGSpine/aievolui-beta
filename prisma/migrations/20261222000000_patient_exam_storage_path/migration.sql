-- Bucket de exames: público → privado (signed URL de curta duração).
--
-- ADITIVA E NÃO DESTRUTIVA: nova coluna nullable `storage_path`. `file_url`
-- NÃO é removida nesta migração — ela é a única fonte do caminho para o
-- backfill de `storage_path` nos registros antigos.
--
-- APÓS ESTA MIGRAÇÃO:
--   1) `npm run backfill:patient-exam-storage` (preenche storage_path a partir
--      do sufixo da URL pública legada; idempotente, aceita DRY_RUN=1).
--   2) Aplique `docs/supabase/patient-exams-private.sql` (bucket privado +
--      policies de Storage negando PostgREST) e rode o SQL de cura de URLs
--      públicas legadas em `docs/supabase/patient-exams-legacy-url-cleanup.sql`.
--
-- Sem o bucket privado e sem o backfill, a Pasta de Exames falha fechada
-- (não vaza dados; apenas não abre o arquivo).

ALTER TABLE "PatientExam" ADD COLUMN IF NOT EXISTS "storage_path" TEXT;
