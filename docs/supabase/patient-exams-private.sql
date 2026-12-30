-- =====================================================================
-- Bucket `patient-exams`: PRIVADO + policies de Storage (PostgREST deny-all)
-- =====================================================================
-- Aplicar uma vez por projecto Supabase (SQL Editor) ANTES de virar tráfego.
--
-- Modelo de acesso:
--   * O bucket é PRIVADO (`public = false`). Nenhum objeto é servido por
--     `/storage/v1/object/public/patient-exams/...`.
--   * Toda leitura/escrita acontece no servidor da aplicação via
--     SUPABASE_SERVICE_ROLE_KEY (Prisma/Server Actions/Route Handlers).
--   * O `anon` e o `authenticated` NÃO têm qualquer acesso direto ao bucket:
--     não há policies permissivas para `storage.objects`. A ausência de
--     allow-policy equivale a DENY (RLS é deny-by-default no Supabase Storage).
--   * Quando o profissional ou o paciente abre um exame, o servidor valida
--     autenticação + autorização (tenant/Intra User ou titular B2C) e emite
--     uma signed URL de 60 s (ver `src/app/api/patient-exams/[examId]/file`).
--
-- LGPD art. 11 e art. 46: dados de saúde em categoria especial; medidas
-- técnicas aptas a proteger contra acesso não autorizado.

-- 1) Garantir que o bucket existe e está privado.
INSERT INTO storage.buckets (id, name, public)
VALUES ('patient-exams', 'patient-exams', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 2) Idempotência: remover qualquer policy antiga que tenha exposto o bucket.
DROP POLICY IF EXISTS "Public read patient-exams" ON storage.objects;
DROP POLICY IF EXISTS "public read patient exams" ON storage.objects;
DROP POLICY IF EXISTS "patient-exams public read" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read patient-exams" ON storage.objects;
DROP POLICY IF EXISTS "deny_postgrest_patient_exams" ON storage.objects;

-- 3) Nenhuma allow-policy para `anon`/`authenticated` no bucket.
--    O Storage aplica deny por omissão; repetimos explicitamente para documentar
--    a intenção e bloquear qualquer policy permissiva herdada do projecto.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 4) Opcional — reforço explícito de deny-all para PostgREST em storage.objects.
--    PostgreSQL não suporta FORCE RLS no owner (service role bypassa), então
--    esta policy nega apenas papéis não-owner (anon/authenticated).
DROP POLICY IF EXISTS "deny_all_patient_exams_objects" ON storage.objects;
CREATE POLICY "deny_all_patient_exams_objects"
  ON storage.objects
  FOR ALL
  TO anon, authenticated
  USING (bucket_id = 'patient-exams' AND false)
  WITH CHECK (bucket_id = 'patient-exams' AND false);

-- Verificação:
--   SELECT id, name, public FROM storage.buckets WHERE id = 'patient-exams';
--   -- esperado: public = false
--   SELECT policyname FROM pg_policies
--   WHERE schemaname = 'storage' AND tablename = 'objects'
--     AND qual ILIKE '%patient-exams%';
--   -- esperado: apenas deny_all_patient_exams_objects
