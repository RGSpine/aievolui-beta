-- Cura de URLs públicas legadas do bucket `evolutions` em Evolution."pdfUrl".
--
-- O bucket `evolutions` era público e `Evolution."pdfUrl"` guardava a URL
-- pública (`.../storage/v1/object/public/evolutions/<path>`). A aplicação já
-- grava o esquema interno `evolution-storage://<path>` e lê via signed URL
-- de 60 s (`/api/evolutions/[id]/pdf`). Esta migração reescreve as linhas
-- antigas para o esquema interno — nenhuma URL pública permanece no banco,
-- de modo que os PDFs podem ser servidos com o bucket privado.
--
-- NOTA: a coluna no banco é `"pdfUrl"` (camelCase — o schema Prisma não usa
-- @map para este campo).
--
-- Execute ANTES de aplicar `docs/supabase/evolutions-private.sql` (bucket
-- privado). É idempotente: linhas já no esquema interno são ignoradas.

-- 1) Reescreve URLs públicas legadas para `evolution-storage://<path>`.
UPDATE "Evolution"
SET "pdfUrl" = 'evolution-storage://' ||
    substring("pdfUrl" from '/storage/v1/object/public/evolutions/(.+)$')
WHERE "pdfUrl" LIKE '%/storage/v1/object/public/evolutions/%'
  AND substring("pdfUrl" from '/storage/v1/object/public/evolutions/(.+)$') IS NOT NULL;

-- 2) Aborta se sobrar alguma URL pública do bucket `evolutions` (não virar o
--    bucket para privado com URLs públicas ainda no banco).
DO $$
DECLARE
  remaining_count INTEGER;
BEGIN
  SELECT count(*) INTO remaining_count
  FROM "Evolution"
  WHERE "pdfUrl" LIKE '%/storage/v1/object/public/evolutions/%';
  IF remaining_count > 0 THEN
    RAISE EXCEPTION 'Evolution: % registro(s) ainda com URL pública do bucket evolutions', remaining_count;
  END IF;
END $$;
