-- Evolução Visual: após clonar o projeto
--   npx prisma migrate deploy
--   npx prisma generate
-- Se "PatientMetric" já existir no banco (ex.: db push antigo), resolva o drift antes do deploy:
--   prisma migrate resolve --applied 20260323120000_add_patient_visual_tables
-- ou alinhe manualmente o histórico de migrações com o estado real do Postgres.

-- Bucket público `images` para partilha de gráficos da Evolução Visual (upload via service role).
-- No Supabase: SQL Editor → New query → colar e executar (ajuste políticas conforme a tua política de segurança).

insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do nothing;

-- Permitir leitura pública dos objetos (o URL público do Storage depende disso).
drop policy if exists "Public read images" on storage.objects;
create policy "Public read images"
on storage.objects for select
using (bucket_id = 'images');

-- Upload apenas com service role (recomendado): não criar policy de INSERT para anon/authenticated;
-- a aplicação usa SUPABASE_SERVICE_ROLE_KEY no endpoint /api/patients/.../metrics/share.

-- Se precisares de upload autenticado direto do cliente (não é o caso atual), defines policy com auth.uid().
