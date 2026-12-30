-- =====================================================================
-- Bucket `evolutions`: PRIVADO + policies de Storage (PostgREST deny-all)
-- =====================================================================
-- Mesmo modelo do `patient-exams` (ver `patient-exams-private.sql`). Aplicar
-- uma vez por projecto Supabase (SQL Editor) ANTES de virar tráfego.
--
-- Modelo de acesso:
--   * O bucket é PRIVADO (`public = false`). Nenhum PDF de evolução é servido
--     por `/storage/v1/object/public/evolutions/...`.
--   * Toda leitura/escrita acontece no servidor da aplicação via
--     SUPABASE_SERVICE_ROLE_KEY. O download é mediado pelos endpoints
--     autenticados `/api/evolutions/[id]/pdf` e `/evolutions/[id]/pdf`
--     (signed URL de 60 s).
--   * `anon`/`authenticated` não têm qualquer allow-policy para o bucket;
--     a policy explícita abaixo reforça deny-all.
--
-- LGPD art. 11 e art. 46: evoluções clínicas são dados de saúde sensíveis.
--
-- PRÉ-REQUISITO: rodar o backfill de `Evolution."pdfUrl"`
-- (`prisma/migrations/20261222003000_evolution_pdf_legacy_url_cleanup`) para
-- trocar URLs públicas legadas por `evolution-storage://<path>`.

-- 1) Garantir que o bucket existe e está privado.
INSERT INTO storage.buckets (id, name, public)
VALUES ('evolutions', 'evolutions', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 2) Idempotência: remover qualquer policy antiga que tenha exposto o bucket.
DROP POLICY IF EXISTS "Public read evolutions" ON storage.objects;
DROP POLICY IF EXISTS "public read evolutions" ON storage.objects;
DROP POLICY IF EXISTS "evolutions public read" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read evolutions" ON storage.objects;
DROP POLICY IF EXISTS "deny_postgrest_evolutions" ON storage.objects;

-- 3) Nenhuma allow-policy para `anon`/`authenticated` no bucket.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 4) Reforço explícito de deny-all para PostgREST em storage.objects.
DROP POLICY IF EXISTS "deny_all_evolutions_objects" ON storage.objects;
CREATE POLICY "deny_all_evolutions_objects"
  ON storage.objects
  FOR ALL
  TO anon, authenticated
  USING (bucket_id = 'evolutions' AND false)
  WITH CHECK (bucket_id = 'evolutions' AND false);

-- Verificação:
--   SELECT id, name, public FROM storage.buckets WHERE id = 'evolutions';
--   -- esperado: public = false
--   SELECT policyname FROM pg_policies
--   WHERE schemaname = 'storage' AND tablename = 'objects'
--     AND qual ILIKE '%evolutions%';
--   -- esperado: deny_all_evolutions_objects
